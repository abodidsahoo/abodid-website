import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { clearResourcePageData } from '../../lib/resources/pageData';

export default function AuthHeader() {
    const [signedIn, setSignedIn] = useState(false);
    const [role, setRole] = useState<'admin' | 'curator' | 'user' | null>(null);
    const [loading, setLoading] = useState(true);
    const [signingOut, setSigningOut] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!supabase) {
            setLoading(false);
            return;
        }

        let active = true;
        const resolveSession = async (session: any) => {
            const isAuthed = Boolean(session?.user && !session.user.is_anonymous);
            if (!active) return;
            setSignedIn(isAuthed);
            if (!isAuthed) {
                setRole(null);
                setLoading(false);
                return;
            }
            try {
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('role')
                    .eq('id', session.user.id)
                    .single();
                if (active) setRole((profile?.role as 'admin' | 'curator' | 'user') || 'user');
            } catch {
                if (active) setRole('user');
            } finally {
                if (active) setLoading(false);
            }
        };

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            if (!active) return;
            if (event === 'SIGNED_OUT') {
                clearResourcePageData();
                localStorage.removeItem('curator_profile');
            }
            void resolveSession(session);
        });

        void supabase.auth.getSession().then(({ data, error: sessionError }) => {
            if (!active) return;
            if (sessionError) console.error('Curator session check failed', sessionError);
            void resolveSession(data.session);
        }).catch((sessionError) => {
            if (!active) return;
            console.error('Curator session check failed', sessionError);
            setLoading(false);
        });

        return () => {
            active = false;
            subscription.unsubscribe();
        };
    }, []);

    const handleSignOut = async () => {
        if (!supabase || signingOut) return;
        setSigningOut(true);
        setError('');
        try {
            const { error: signOutError } = await supabase.auth.signOut();
            if (signOutError) throw signOutError;
            clearResourcePageData();
            localStorage.removeItem('curator_profile');
            setSignedIn(false);
            setRole(null);
        } catch (signOutError) {
            console.error('Curator sign out failed', signOutError);
            setError('Could not log out. Please try again.');
        } finally {
            setSigningOut(false);
        }
    };

    if (loading) return <div className="resources-auth-placeholder" aria-hidden="true" />;

    const manageHref = role === 'admin'
        ? '/admin/dashboard?section=hub_resources'
        : '/resources/dashboard';

    return (
        <div className="resources-auth">
            {signedIn ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {(role === 'admin' || role === 'curator') && (
                        <a className="resources-auth__button" href={manageHref}>Manage</a>
                    )}
                    <button type="button" className="resources-auth__button" onClick={handleSignOut} disabled={signingOut}>
                        {signingOut ? 'Logging out…' : 'Log out'}
                    </button>
                </div>
            ) : (
                <a className="resources-auth__button" href="/resources/login?redirect=%2Fresources%2Fdashboard">Curator login</a>
            )}
            {error && <span className="resources-auth__error" role="alert">{error}</span>}
        </div>
    );
}
