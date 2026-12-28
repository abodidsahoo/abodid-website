import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFile(new URL(path, import.meta.url), 'utf8');

const EXPECTED_SECTION_IDS = [
    'dashboard',
    'media_library',
    'portfolio_projects',
    'photography',
    'photo_stories',
    'films',
    'lab_experiments',
    'research',
    'moodboard_items',
    'hub_resources',
    'reading_digest',
    'xr_showcase',
    'blog',
    'newsletter',
    'instagram',
    'network_intelligence',
    'feedback',
    'home_cards',
    'brands',
    'media_mentions',
    'design_system',
    'page_metadata',
    'analytics',
    'users',
    'opportunities',
];

describe('Creator Studio Material 3 sidebar', () => {
    it('preserves all 25 existing section IDs and separates personal Opportunities from admin', async () => {
        const dashboard = await read('../../src/components/admin/AdminDashboard.jsx');
        for (const id of EXPECTED_SECTION_IDS) {
            expect(dashboard, `missing section id: ${id}`).toContain(`id: '${id}'`);
        }
        expect(dashboard).toContain("externalHref: '/opportunities'");
        expect(dashboard).toContain("id: 'opportunities', label: 'Opportunity Administration'");
        expect(dashboard).toContain("opportunities: '/admin/opportunities'");
        expect(dashboard).toContain("signOut({ scope: 'local' })");
    });

    it('uses exact Material 3 widths, surface, defaults, and zero left-edge active indicator bars', async () => {
        const [css, component] = await Promise.all([
            read('../../src/components/admin/creator-studio-sidebar.css'),
            read('../../src/components/admin/CreatorStudioSidebar.jsx'),
        ]);

        expect(css).toContain('--cs-sidebar-expanded: 248px;');
        expect(css).toContain('--cs-sidebar-collapsed: 64px;');
        expect(css).toContain('--cs-bg: #F7F9FC;');
        expect(css).not.toMatch(/\.cs-nav-item\.is-active[^}]*border-left/i);
        expect(css).not.toMatch(/\.cs-nav-item\.is-active::before/i);

        expect(component).toContain("DEFAULT_PINNED_IDS = ['moodboard_items', 'personal_opportunities', 'hub_resources']");
        expect(component).toContain("creator-studio-sidebar-prefs-v1:");
        expect(component).toContain('aria-current={isActive ? \'page\' : undefined}');
        expect(component).toContain('data-cs-tooltip');
        expect(component).toContain('View Website');
        expect(component).toContain('Sign Out');
    });
});
