import React, { useEffect, useId, useState } from 'react';
import { LoaderCircle, RotateCcw, Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { resolveImageAltText } from '../../lib/media/altText';

const getBearerToken = async (explicitToken) => {
    if (explicitToken) return explicitToken;
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || '';
};

/**
 * Reusable contextual alt text control for any image placement in Creator Studio.
 *
 * - Inherits live default alt text from media_assets.alt_text.
 * - Saves overrides independently per placementKey in media_alt_overrides.
 * - Never alters media_assets.alt_text or other placements.
 * - AI generation ("Generate for this context") runs strictly on explicit click.
 */
export default function ContextualAltControl({
    placementKey,
    area = 'general',
    entityId = '',
    slot = '',
    imageUrl = '',
    objectKey = '',
    defaultAlt: initialDefaultAlt = '',
    value = '',
    decorative = false,
    context = {},
    accessToken = '',
    label = 'Alt text',
    onChange,
}) {
    const fieldId = useId();
    const [defaultAlt, setDefaultAlt] = useState(initialDefaultAlt || '');
    const [draft, setDraft] = useState(value || '');
    const [isDecorative, setIsDecorative] = useState(Boolean(decorative));
    const [source, setSource] = useState(decorative ? 'decorative' : value?.trim() ? 'manual' : 'inherited');
    const [generating, setGenerating] = useState(false);
    const [saving, setSaving] = useState(false);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        setDraft(value || '');
    }, [value]);

    useEffect(() => {
        setIsDecorative(Boolean(decorative));
    }, [decorative]);

    useEffect(() => {
        if (initialDefaultAlt) setDefaultAlt(initialDefaultAlt);
    }, [initialDefaultAlt]);

    useEffect(() => {
        if (!placementKey || (!imageUrl && !objectKey)) return undefined;
        let active = true;
        (async () => {
            try {
                const token = await getBearerToken(accessToken);
                if (!token) return;
                const params = new URLSearchParams({ placementKey });
                if (imageUrl) params.set('imageUrl', imageUrl);
                if (objectKey) params.set('objectKey', objectKey);
                const res = await fetch(`/api/admin/media/alt-override?${params.toString()}`, {
                    headers: { Authorization: `Bearer ${token}` },
                });
                if (!res.ok) return;
                const data = await res.json();
                if (!active) return;
                setDefaultAlt(data.defaultAlt || initialDefaultAlt || '');
                if (data.override) {
                    const nextDeco = Boolean(data.override.is_decorative);
                    const nextText = data.override.alt_text_override || '';
                    setIsDecorative(nextDeco);
                    setDraft(nextText);
                    setSource(nextDeco ? 'decorative' : (data.override.alt_text_source || 'manual'));
                    onChange?.({ alt: nextDeco ? '' : nextText, decorative: nextDeco, source: nextDeco ? 'decorative' : (data.override.alt_text_source || 'manual') });
                }
            } catch {
                // Fail open quietly so editors remain usable even offline or before auth refresh.
            }
        })();
        return () => { active = false; };
    }, [placementKey, imageUrl, objectKey, accessToken]);

    const resolved = resolveImageAltText({
        decorative: isDecorative,
        contextualAlt: draft,
        defaultAlt,
    });

    const persistOverride = async ({ nextAlt, nextDecorative, nextSource = 'manual', model = null }) => {
        if (!placementKey) {
            onChange?.({ alt: nextDecorative ? '' : nextAlt, decorative: nextDecorative, source: nextSource });
            return;
        }
        setSaving(true);
        setError('');
        setStatus('');
        try {
            const token = await getBearerToken(accessToken);
            if (!token) throw new Error('Sign in again to save alt text overrides.');
            const res = await fetch('/api/admin/media/alt-override', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    placementKey,
                    area,
                    entityId,
                    slot,
                    imageUrl,
                    objectKey,
                    altText: nextAlt,
                    isDecorative: nextDecorative,
                    source: nextSource === 'ai' ? 'ai' : 'manual',
                    model,
                }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(payload.error || 'Could not save alt text override.');
            setSource(nextDecorative ? 'decorative' : (nextAlt.trim() ? nextSource : 'inherited'));
            setStatus(nextDecorative ? 'Marked as decorative (alt="").' : nextAlt.trim() ? 'Override saved for this placement.' : 'Using library default.');
            onChange?.({ alt: nextDecorative ? '' : nextAlt, decorative: nextDecorative, source: nextDecorative ? 'decorative' : (nextAlt.trim() ? nextSource : 'inherited') });
        } catch (err) {
            setError(err.message || 'Could not save override.');
        } finally {
            setSaving(false);
        }
    };

    const generateContextual = async () => {
        if (generating || (!imageUrl && !objectKey)) return;
        setGenerating(true);
        setError('');
        setStatus('');
        try {
            const token = await getBearerToken(accessToken);
            if (!token) throw new Error('Sign in again to generate alt text.');
            const res = await fetch('/api/admin/media/alt-text', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    action: 'contextual',
                    imageUrl,
                    objectKey,
                    context: { area, ...context },
                }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(payload.error || 'Could not generate contextual alt text.');
            if (payload.decorativeSuggested) {
                setIsDecorative(true);
                setDraft('');
                setSource('decorative');
                setStatus('AI suggested this image may be decorative — save or edit below.');
                onChange?.({ alt: '', decorative: true, source: 'decorative' });
            } else {
                setIsDecorative(false);
                setDraft(payload.altText || '');
                setSource('ai');
                setStatus(`Draft ready (${payload.model || 'AI'}) — review and keep or edit.`);
                onChange?.({ alt: payload.altText || '', decorative: false, source: 'ai' });
            }
        } catch (err) {
            setError(err.message || 'Could not generate contextual alt text.');
        } finally {
            setGenerating(false);
        }
    };

    const resetToDefault = async () => {
        setDraft('');
        setIsDecorative(false);
        setSource('inherited');
        setError('');
        if (placementKey) {
            try {
                const token = await getBearerToken(accessToken);
                if (token) {
                    await fetch(`/api/admin/media/alt-override?placementKey=${encodeURIComponent(placementKey)}`, {
                        method: 'DELETE',
                        headers: { Authorization: `Bearer ${token}` },
                    });
                }
            } catch {
                // Keep UI reset even if network fails briefly.
            }
        }
        setStatus(defaultAlt ? 'Reset to library default.' : 'Override cleared (library default is currently empty).');
        onChange?.({ alt: defaultAlt || '', decorative: false, source: 'inherited' });
    };

    const badgeText = resolved.source === 'decorative'
        ? 'Decorative'
        : resolved.source === 'contextual'
            ? (source === 'ai' ? 'AI override' : 'Override')
            : resolved.source === 'default'
                ? 'Inherited default'
                : 'Missing';

    return (
        <div
            className="contextual-alt-control"
            style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                padding: '10px 12px',
                border: '1px solid var(--border-subtle, #e2e8f0)',
                borderRadius: '8px',
                background: 'var(--surface-subtle, #f8fafc)',
                marginTop: '8px',
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <label htmlFor={fieldId} style={{ fontWeight: 600, fontSize: '0.82rem' }}>{label}</label>
                <span
                    style={{
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '999px',
                        border: '1px solid currentColor',
                        opacity: resolved.source === 'missing' ? 0.9 : 0.78,
                        color: resolved.source === 'missing' ? '#b45309' : resolved.source === 'decorative' ? '#64748b' : '#2563eb',
                    }}
                >
                    {badgeText}
                </span>
            </div>

            {!isDecorative && (
                <textarea
                    id={fieldId}
                    rows={2}
                    maxLength={2000}
                    value={draft}
                    placeholder={defaultAlt ? `Using default: ${defaultAlt}` : 'No description yet — add manually or generate for this context'}
                    onChange={(event) => {
                        const next = event.target.value;
                        setDraft(next);
                        setSource(next.trim() ? 'manual' : 'inherited');
                        onChange?.({ alt: next, decorative: false, source: next.trim() ? 'manual' : 'inherited' });
                    }}
                    style={{
                        width: '100%',
                        resize: 'vertical',
                        borderRadius: '6px',
                        border: '1px solid var(--border-subtle, #cbd5e1)',
                        padding: '7px 9px',
                        font: 'inherit',
                        fontSize: '0.85rem',
                    }}
                />
            )}

            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', cursor: 'pointer', marginRight: 'auto' }}>
                    <input
                        type="checkbox"
                        checked={isDecorative}
                        onChange={(event) => {
                            const nextDeco = event.target.checked;
                            setIsDecorative(nextDeco);
                            persistOverride({ nextAlt: nextDeco ? '' : draft, nextDecorative: nextDeco, nextSource: 'manual' });
                        }}
                    />
                    Mark as decorative
                </label>
                {!isDecorative && (
                    <button
                        type="button"
                        onClick={generateContextual}
                        disabled={generating || (!imageUrl && !objectKey)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', padding: '4px 9px', borderRadius: '6px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', cursor: 'pointer' }}
                    >
                        {generating ? <LoaderCircle size={13} /> : <Sparkles size={13} />}
                        {generating ? 'Generating…' : 'Generate for this context'}
                    </button>
                )}
                {placementKey && (draft.trim() || isDecorative) && (
                    <button
                        type="button"
                        onClick={() => persistOverride({ nextAlt: draft, nextDecorative: isDecorative, nextSource: source === 'ai' ? 'ai' : 'manual' })}
                        disabled={saving}
                        style={{ fontSize: '0.78rem', padding: '4px 9px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                    >
                        {saving ? 'Saving…' : 'Save override'}
                    </button>
                )}
                {(draft.trim() || isDecorative) && (
                    <button
                        type="button"
                        onClick={resetToDefault}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', padding: '4px 8px', borderRadius: '6px', border: '1px solid transparent', background: 'transparent', color: '#475569', cursor: 'pointer' }}
                    >
                        <RotateCcw size={12} />
                        Reset to default
                    </button>
                )}
            </div>

            {status && <small style={{ color: '#475569', fontSize: '0.75rem' }} role="status">{status}</small>}
            {error && <small style={{ color: '#b91c1c', fontSize: '0.75rem' }} role="alert">{error}</small>}
        </div>
    );
}
