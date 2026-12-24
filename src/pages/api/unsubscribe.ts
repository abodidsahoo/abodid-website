export const prerender = false;

import type { APIRoute } from 'astro';
import { createClient } from '@supabase/supabase-js';
import { normalizeEmail, verifyUnsubscribeToken } from '../../lib/newsletter/unsubscribe.js';

export const POST: APIRoute = async ({ request }) => {
    const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL;
    const supabaseKey = import.meta.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseKey) {
        return new Response(JSON.stringify({ error: 'Server configuration error' }), { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    try {
        const url = new URL(request.url);
        const contentType = (request.headers.get('content-type') || '').toLowerCase();
        let email = '';

        if (contentType.includes('application/json')) {
            const body = await request.json().catch(() => ({}));
            email = normalizeEmail(body?.email);
        } else {
            // RFC 8058 one-click unsubscribe POST from Gmail/Yahoo/Apple Mail
            const queryEmail = normalizeEmail(url.searchParams.get('email'));
            const queryToken = url.searchParams.get('token') || '';
            const formText = await request.text().catch(() => '');
            const formParams = new URLSearchParams(formText);
            const isOneClick = formParams.get('List-Unsubscribe') === 'One-Click';

            if (!queryEmail || !isOneClick) {
                return new Response(JSON.stringify({ error: 'Invalid unsubscribe request' }), { status: 400 });
            }

            if (!verifyUnsubscribeToken(queryEmail, queryToken, supabaseKey)) {
                return new Response(JSON.stringify({ error: 'Invalid unsubscribe token' }), { status: 403 });
            }

            email = queryEmail;
        }

        if (!email) {
            return new Response(JSON.stringify({ error: 'Email is required' }), { status: 400 });
        }

        // Act as service role to update status regardless of RLS for public unsubscribe
        const { error } = await supabase
            .from('subscribers')
            .update({ status: 'unsubscribed' })
            .ilike('email', email);

        if (error) throw error;

        return new Response(JSON.stringify({ success: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });

    } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message || 'Failed to unsubscribe' }), {
            status: 500,
            headers: { 'Content-Type': 'application/json' }
        });
    }
};
