import { useEffect } from 'react';

// The same panel is a docked landmark on desktop and a modal drawer in a
// constrained CMS column. Popover promotion avoids the admin shell's stacking
// contexts; fixed positioning remains the fallback in older browsers.
export default function useMediaLibraryPanel(ref, modal, open, onClose, returnFocusRef) {
    useEffect(() => {
        const panel = ref.current;
        if (!panel || !modal || !open) return undefined;
        const previousFocus = document.activeElement;
        const inertNodes = [];
        let branch = panel;
        while (branch.parentElement && branch !== document.body) {
            for (const sibling of branch.parentElement.children) {
                if (sibling === branch || ['STYLE', 'SCRIPT', 'LINK'].includes(sibling.tagName)) continue;
                inertNodes.push([sibling, sibling.inert]);
                sibling.inert = true;
            }
            branch = branch.parentElement;
        }
        let fallbackBackdrop;
        if (typeof panel.showPopover === 'function') panel.showPopover();
        else {
            fallbackBackdrop = document.createElement('div');
            fallbackBackdrop.className = 'media-panel-backdrop';
            fallbackBackdrop.setAttribute('aria-hidden', 'true');
            panel.parentElement.append(fallbackBackdrop);
        }
        const focusable = () => [...panel.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]')]
            .filter((element) => element.getClientRects().length && !element.closest('[inert]'));
        focusable()[0]?.focus({ preventScroll: true });
        const keydown = (event) => {
            // A nested context menu or native preview dialog owns its own keys.
            if (!panel.contains(event.target)) return;
            if (event.target.closest('dialog[open], [role="menu"]')) return;
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); }
            if (event.key !== 'Tab') return;
            const targets = focusable();
            const first = targets[0];
            const last = targets.at(-1);
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
            else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        };
        const outside = (event) => {
            const box = panel.getBoundingClientRect();
            if (!panel.contains(event.target) || (event.target === panel && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom))) onClose();
        };
        document.addEventListener('keydown', keydown, true);
        document.addEventListener('pointerdown', outside);
        return () => {
            document.removeEventListener('keydown', keydown, true);
            document.removeEventListener('pointerdown', outside);
            if (typeof panel.hidePopover === 'function' && panel.matches(':popover-open')) panel.hidePopover();
            fallbackBackdrop?.remove();
            inertNodes.forEach(([element, previous]) => { element.inert = previous; });
            const target = returnFocusRef?.current || previousFocus;
            if (target?.isConnected) target.focus({ preventScroll: true });
        };
    }, [modal, open, onClose, ref, returnFocusRef]);
}
