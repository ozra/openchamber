import React from 'react';
import { mobileZoomScale } from '@/lib/mobileZoom';
import { isCapacitorApp } from '@/lib/platform';

import { ComposerDockContext, findComposerDock, type DockComposer } from '@/components/chat/composer/state/composerDock';
import { createPinTracker, keyboardOverlap } from '@/components/chat/composer/state/useMobileViewportPin';

const dockRowHeight = (host: HTMLElement): number => {
    const row = host.querySelector<HTMLElement>('[data-composer-dock-row]');
    if (!row) return 0;
    let height = 0;
    for (const child of row.children) {
        if (child instanceof HTMLElement) height += child.offsetHeight;
    }
    return height;
};

export function useComposerDockHost(scrollNode: HTMLElement | null) {
    const [host] = React.useState(() => {
        const node = document.createElement('div');
        node.className = 'contents';
        return node;
    });
    const anchorRef = React.useRef<HTMLDivElement | null>(null);
    const attachAnchor = React.useCallback((node: HTMLDivElement | null) => {
        anchorRef.current = node;
        if (node && !host.isConnected) node.appendChild(host);
    }, [host]);
    React.useEffect(() => () => host.remove(), [host]);

    const dock = React.useCallback<DockComposer>((docked) => {
        const anchor = anchorRef.current;
        if (!anchor) return false;
        const slot = anchor.parentElement;
        const column = anchor.closest<HTMLElement>('[data-composer-bound]');
        const target = docked ? findComposerDock(scrollNode) : null;
        if (target) {
            if (host.parentElement !== target) target.appendChild(host);
            column?.setAttribute('data-composer-docked', '');
            slot?.style.setProperty('--oc-composer-dock-row', `${dockRowHeight(host)}px`);
            return true;
        }
        if (host.parentElement !== anchor) anchor.appendChild(host);
        column?.removeAttribute('data-composer-docked');
        slot?.style.removeProperty('--oc-composer-dock-row');
        return false;
    }, [host, scrollNode]);

    return { host, attachAnchor, dock };
}

export function useComposerDockRequest(wantsDock: boolean): boolean {
    const dock = React.useContext(ComposerDockContext);
    const [docked, setDocked] = React.useState(false);
    React.useLayoutEffect(() => {
        if (!dock || !wantsDock) {
            setDocked(false);
            return;
        }
        setDocked(dock(true));
        return () => {
            dock(false);
        };
    }, [dock, wantsDock]);
    return docked;
}

export function useDockedComposerAnchor(docked: boolean, formRef: React.RefObject<HTMLFormElement | null>) {
    React.useLayoutEffect(() => {
        if (!docked) return;
        const form = formRef.current;
        const scroller = form?.closest<HTMLElement>('.chat-scroll');
        const content = scroller?.firstElementChild;
        if (!form || !scroller || !content) return;
        const offsetInContent = () => form.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
        let last = offsetInContent();
        const hold = () => {
            const next = offsetInContent();
            const shift = next - last;
            last = next;
            if (shift === 0) return;
            const box = form.getBoundingClientRect();
            const area = scroller.getBoundingClientRect();
            const wasVisible = box.bottom - shift > area.top && box.top - shift < area.bottom;
            if (wasVisible) scroller.scrollTop += shift;
        };
        const mutations = new MutationObserver(hold);
        mutations.observe(content, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
        const resizes = new ResizeObserver(hold);
        resizes.observe(content);
        return () => {
            mutations.disconnect();
            resizes.disconnect();
        };
    }, [docked, formRef]);
}

export function useDockedColumnAboveKeyboard(
    docked: boolean,
    formRef: React.RefObject<HTMLFormElement | null>,
    revealCaret: () => void,
    draftFormScrolls = false,
) {
    React.useLayoutEffect(() => {
        if (isCapacitorApp()) {
            if (!docked && !draftFormScrolls) return;
            window.addEventListener('oc:keyboard-settled', revealCaret);
            return () => window.removeEventListener('oc:keyboard-settled', revealCaret);
        }
        if (!docked) return;
        const vv = window.visualViewport;
        const form = formRef.current;
        const column = form?.closest<HTMLElement>('[data-composer-bound]');
        if (!vv || !form || !column) return;

        let lastKey = '';
        const tracker = createPinTracker(() => {
            const overlap = keyboardOverlap(document.documentElement.clientHeight, vv.offsetTop, vv.height) / mobileZoomScale();
            const key = `${overlap}|${Math.round(vv.height)}`;
            if (key === lastKey) return false;
            lastKey = key;
            column.style.height = overlap > 0 ? `calc(100% - ${overlap}px)` : '';
            revealCaret();
            return true;
        });
        const wake = tracker.wake;
        vv.addEventListener('resize', wake);
        vv.addEventListener('scroll', wake);
        window.addEventListener('resize', wake);
        form.addEventListener('focusin', wake);
        tracker.wake();

        return () => {
            vv.removeEventListener('resize', wake);
            vv.removeEventListener('scroll', wake);
            window.removeEventListener('resize', wake);
            form.removeEventListener('focusin', wake);
            tracker.stop();
            column.style.height = '';
        };
    }, [docked, draftFormScrolls, formRef, revealCaret]);
}
