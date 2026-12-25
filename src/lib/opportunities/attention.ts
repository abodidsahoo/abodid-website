import type { Opportunity } from './types';

const HOUR_MS = 1000 * 60 * 60;
const ATTENTION_WINDOW_HOURS = 7 * 24;
const MAX_DEADLINE_OFFSET_HOURS = 1_000_000;

export function getOpportunityActionAt(opportunity: Opportunity): string | null {
    return opportunity.deadline_at || opportunity.event_date || null;
}

export function doesOpportunityRequireAction(opportunity: Opportunity): boolean {
    return opportunity.status === 'reviewing';
}

export function isOutstandingDirectTask(opportunity: Opportunity): boolean {
    return doesOpportunityRequireAction(opportunity)
        && Boolean(opportunity.source_url?.startsWith('https://direct.entry/'))
        && Boolean(opportunity.event_date);
}

export function isOpportunityPastDeadline(opportunity: Opportunity, now = Date.now()): boolean {
    if (opportunity.deadline_confidence === 'rolling') return false;

    const actionableAt = getOpportunityActionAt(opportunity);
    if (!actionableAt) return false;

    const actionableTimestamp = Date.parse(actionableAt);
    return Number.isFinite(actionableTimestamp) && actionableTimestamp < now;
}

export function isOpportunityAttention(opportunity: Opportunity, now = Date.now()): boolean {
    if (!doesOpportunityRequireAction(opportunity)) return false;
    if (isOpportunityPastDeadline(opportunity, now) && !isOutstandingDirectTask(opportunity)) {
        return false;
    }
    if (opportunity.is_high_priority) return true;

    const actionableAt = getOpportunityActionAt(opportunity);
    if (!actionableAt) return false;

    const diffHours = (new Date(actionableAt).getTime() - now) / HOUR_MS;
    return diffHours > 0 && diffHours <= ATTENTION_WINDOW_HOURS;
}

export function opportunityAttentionScore(opportunity: Opportunity, now = Date.now()): number {
    if (!doesOpportunityRequireAction(opportunity)) return 10_000_000;

    // Concrete upcoming deadlines always outrank rolling, undated, or expired
    // items so stale high-priority entries cannot bury imminent work.
    const actionableAt = getOpportunityActionAt(opportunity);

    if (actionableAt) {
        const diffHours = (new Date(actionableAt).getTime() - now) / HOUR_MS;
        if (Number.isFinite(diffHours) && diffHours >= 0) {
            const boundedHours = Math.min(diffHours, MAX_DEADLINE_OFFSET_HOURS - 1);
            const tier = opportunity.is_high_priority ? 0 : 1_000_000;
            return tier + boundedHours;
        }
        if (Number.isFinite(diffHours) && diffHours < 0) {
            const fallbackTier = opportunity.is_high_priority ? 2_000_000 : 3_000_000;
            return fallbackTier + 200_000;
        }
    }

    const fallbackTier = opportunity.is_high_priority ? 2_000_000 : 3_000_000;
    if (opportunity.deadline_confidence === 'rolling') return fallbackTier;
    return fallbackTier + 100_000;
}

export function selectAttentionOpportunities(opportunities: Opportunity[], now = Date.now()): Opportunity[] {
    return opportunities
        .filter((opportunity) => isOpportunityAttention(opportunity, now))
        .sort((first, second) => (
            opportunityAttentionScore(first, now) - opportunityAttentionScore(second, now)
        ));
}
