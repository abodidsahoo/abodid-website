import React from 'react';
import { getOpportunityCategoryIconUrl } from '../../lib/opportunities/ui-helpers';
import '../../styles/opportunity-category-icon.css';

/** The PNG supplies only its alpha channel; the local foreground supplies the ink. */
export function OpportunityCategoryIcon({ category, className = '' }: {
    category?: string | null;
    className?: string;
}) {
    return (
        <span
            aria-hidden="true"
            className={`opp-category-glyph ${className}`}
            style={{ '--opp-category-mask': `url("${getOpportunityCategoryIconUrl(category)}")` } as React.CSSProperties}
        />
    );
}
