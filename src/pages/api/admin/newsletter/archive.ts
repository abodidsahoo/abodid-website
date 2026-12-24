export const prerender = false;

import type { APIRoute } from 'astro';
import { authorizeAdminRequest, jsonResponse } from '../../../../lib/admin/serverAuth';
import { isUuid, parseNewsletterArchiveEntry } from '../../../../lib/newsletter/archive.js';

export const GET: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    try {
        const { supabase } = authorization;
        const { data: broadcasts, error } = await supabase
            .from('newsletter_broadcasts')
            .select('id, newsletter_id, subject, message, sent_count, created_at')
            .order('created_at', { ascending: false })
            .limit(200);

        if (error) throw error;

        const linkedIds = Array.from(new Set(
            (broadcasts || []).map((row) => row.newsletter_id).filter(Boolean),
        ));

        const linkedMap = new Map<string, Record<string, any>>();
        if (linkedIds.length > 0) {
            const { data: linkedRows } = await supabase
                .from('newsletters')
                .select('id, preview_text, sender_name, sender_email, status, sent_at')
                .in('id', linkedIds);

            for (const item of linkedRows || []) {
                linkedMap.set(item.id, item);
            }
        }

        const items = (broadcasts || []).map((row) => parseNewsletterArchiveEntry(
            row,
            row.newsletter_id ? linkedMap.get(row.newsletter_id) : null,
        ));

        return jsonResponse({ items });
    } catch (error: any) {
        console.error('Could not load newsletter archive:', error);
        return jsonResponse({ error: error?.message || 'Could not load sent newsletters.' }, 500);
    }
};

export const DELETE: APIRoute = async ({ request }) => {
    const authorization = await authorizeAdminRequest(request);
    if (!authorization.ok) return authorization.response;

    try {
        const body = await request.json().catch(() => ({}));
        const id = String(body?.id || '').trim();
        const deleteLinkedNewsletter = Boolean(body?.deleteLinkedNewsletter);

        if (!isUuid(id)) {
            return jsonResponse({ error: 'Invalid archive entry ID.' }, 400);
        }

        const { supabase } = authorization;
        const { data: existing, error: fetchError } = await supabase
            .from('newsletter_broadcasts')
            .select('id, newsletter_id')
            .eq('id', id)
            .maybeSingle();

        if (fetchError) throw fetchError;
        if (!existing) {
            return jsonResponse({ error: 'Archive entry not found.' }, 404);
        }

        const { error: deleteError } = await supabase
            .from('newsletter_broadcasts')
            .delete()
            .eq('id', id);

        if (deleteError) throw deleteError;

        let deletedNewsletterId: string | null = null;
        if (deleteLinkedNewsletter && existing.newsletter_id) {
            const { count } = await supabase
                .from('newsletter_broadcasts')
                .select('id', { count: 'exact', head: true })
                .eq('newsletter_id', existing.newsletter_id);

            if ((count || 0) === 0) {
                const { error: nlDeleteError } = await supabase
                    .from('newsletters')
                    .delete()
                    .eq('id', existing.newsletter_id)
                    .eq('is_template', false);

                if (!nlDeleteError) {
                    deletedNewsletterId = existing.newsletter_id;
                }
            }
        }

        return jsonResponse({ deleted: true, id, deletedNewsletterId });
    } catch (error: any) {
        console.error('Could not delete newsletter archive entry:', error);
        return jsonResponse({ error: error?.message || 'Could not delete sent newsletter.' }, 500);
    }
};
