
import React from 'react';

import { isCapacitorApp, isIPadDevice } from '@/lib/platform';
import { mobileZoomScale } from '@/lib/mobileZoom';
import type { ComposerEditorHandle } from '../editor/ComposerEditor';

const isAndroidBrowser = (): boolean => /Android/i.test(navigator.userAgent);

// external: #4326 iPad standalone Safari can reopen the keyboard without revealing the field or firing a viewport resize.
const isIPadHomeScreenApp = (): boolean => (
    isIPadDevice() && window.matchMedia?.('(display-mode: standalone)').matches === true
);

export interface MobileViewportPinOptions {
    isMobile: boolean;
    isFullscreen: boolean;
    isDraftScreen: boolean;
    isFocused: boolean;
    isDocked: boolean;
    formRef: React.RefObject<HTMLFormElement | null>;
    editorRef: React.RefObject<ComposerEditorHandle | null>;
}

function releaseForm(form: HTMLFormElement): void {
    form.style.position = '';
    form.style.left = '';
    form.style.right = '';
    form.style.width = '';
    form.style.top = '';
    form.style.height = '';
    form.style.zIndex = '';
    form.style.background = '';
    form.style.maxHeight = '';
    form.style.overflowY = '';
}

// external: #5072 Silent keyboard changes require measurement, but per-frame polling keeps a settled page rendering.
const SETTLE_MS = 1000;
const IDLE_CHECK_MS = 250;

interface PinTracker {
    wake: () => void;
    stop: () => void;
}

export function createPinTracker(measure: () => boolean): PinTracker {
    let running = false;
    let frame = 0;
    let check: number | undefined;
    let activeUntil = 0;

    const stop = () => {
        running = false;
        cancelAnimationFrame(frame);
        window.clearTimeout(check);
    };
    const tick = (now = performance.now()) => {
        if (measure()) activeUntil = now + SETTLE_MS;
        if (!running) return;
        if (now < activeUntil) frame = requestAnimationFrame(tick);
        else check = window.setTimeout(tick, IDLE_CHECK_MS);
    };
    const wake = () => {
        stop();
        running = true;
        activeUntil = performance.now() + SETTLE_MS;
        tick();
    };
    return { wake, stop };
}

interface KeyboardPin {
    top: number;
    maxHeight: number | null;
}

function resolveKeyboardPin(input: {
    layoutHeight: number;
    viewportTop: number;
    viewportHeight: number;
    columnTop: number;
    contentHeight: number;
}): KeyboardPin {
    const visibleTop = Math.max(0, input.viewportTop, input.columnTop);
    const visibleBottom = Math.min(input.viewportTop + input.viewportHeight, input.layoutHeight);
    const room = Math.max(0, Math.floor(visibleBottom - visibleTop));
    if (input.contentHeight <= room) {
        return { top: Math.max(0, Math.floor(visibleBottom - input.contentHeight)), maxHeight: null };
    }
    return { top: Math.floor(visibleTop), maxHeight: room };
}

export function keyboardOverlap(layoutHeight: number, viewportTop: number, viewportHeight: number): number {
    return Math.max(0, Math.floor(layoutHeight - (viewportTop + viewportHeight)));
}

function listenForPinMoves(form: HTMLFormElement, vv: VisualViewport, wake: () => void, slot?: Element): () => void {
    const resize = new ResizeObserver(wake);
    resize.observe(form);
    if (slot) resize.observe(slot);
    form.addEventListener('focusin', wake);
    form.addEventListener('pointerdown', wake);
    vv.addEventListener('resize', wake);
    vv.addEventListener('scroll', wake);
    window.addEventListener('resize', wake);
    return () => {
        resize.disconnect();
        form.removeEventListener('focusin', wake);
        form.removeEventListener('pointerdown', wake);
        vv.removeEventListener('resize', wake);
        vv.removeEventListener('scroll', wake);
        window.removeEventListener('resize', wake);
    };
}

export function useMobileViewportPin(options: MobileViewportPinOptions): void {
    const { isMobile, isFullscreen, isDraftScreen, isFocused, isDocked, formRef, editorRef } = options;

    React.useLayoutEffect(() => {
        if (!isMobile || !isFullscreen || isCapacitorApp()) return;
        const vv = window.visualViewport;
        const form = formRef.current;
        const editor = editorRef.current;
        if (!vv || !form) return;

        document.documentElement.classList.add('oc-browser-kb-fullscreen');

        const apply = () => {
            const scale = mobileZoomScale();
            const top = Math.max(0, Math.floor(vv.offsetTop / scale));
            const layoutHeight = document.documentElement.clientHeight / scale;
            form.style.position = 'fixed';
            form.style.left = '0';
            form.style.right = '0';
            form.style.top = `${top}px`;
            form.style.height = `${Math.floor(Math.min(vv.height / scale, layoutHeight - top))}px`;
            form.style.zIndex = '40';
            form.style.background = 'var(--background)';
        };

        apply();
        vv.addEventListener('resize', apply);
        vv.addEventListener('scroll', apply);
        window.addEventListener('resize', apply);
        window.addEventListener('scroll', apply, true);

        return () => {
            vv.removeEventListener('resize', apply);
            vv.removeEventListener('scroll', apply);
            window.removeEventListener('resize', apply);
            window.removeEventListener('scroll', apply, true);
            document.documentElement.classList.remove('oc-browser-kb-fullscreen');
            releaseForm(form);
            requestAnimationFrame(() => {
                if (editor?.isFocused()) {
                    editor.getScrollDOM()?.scrollIntoView({ block: 'nearest' });
                }
            });
        };
    }, [editorRef, formRef, isFullscreen, isMobile]);

    React.useLayoutEffect(() => {
        if (!isMobile || isCapacitorApp()) return;
        if (isFullscreen || isDocked || !isFocused) return;
        if (!isDraftScreen && !isAndroidBrowser()) return;
        const vv = window.visualViewport;
        const form = formRef.current;
        const slot = form?.closest('[data-composer-slot]');
        if (!vv || !form || !slot) return;

        let lastLeft: number | undefined;
        let lastWidth: number | undefined;
        let lastPin = '';
        const tracker = createPinTracker(() => {
            const rect = slot.getBoundingClientRect();
            const vvLeft = vv.offsetLeft;
            const scale = mobileZoomScale();
            const left = Math.ceil(Math.max(rect.left, vvLeft) / scale);
            const width = Math.floor(Math.min(rect.right, vvLeft + vv.width) / scale) - left;
            const hasBounds = width > 0;
            const pinning = lastWidth === undefined;
            if (pinning && !hasBounds) return false;

            if (pinning) {
                form.style.position = 'fixed';
                form.style.zIndex = '40';
                form.style.background = 'var(--background)';
            }
            if (hasBounds) {
                if (left !== lastLeft) {
                    lastLeft = left;
                    form.style.left = `${left}px`;
                }
                if (width !== lastWidth) {
                    lastWidth = width;
                    form.style.width = `${width}px`;
                }
            }
            const pin = resolveKeyboardPin({
                layoutHeight: document.documentElement.clientHeight / scale,
                viewportTop: vv.offsetTop / scale,
                viewportHeight: vv.height / scale,
                columnTop: (form.closest('[data-composer-bound]')?.getBoundingClientRect().top ?? 0) / scale,
                contentHeight: form.scrollHeight,
            });
            const key = `${pin.top}|${pin.maxHeight}`;
            if (key === lastPin) return false;
            lastPin = key;
            form.style.top = `${pin.top}px`;
            form.style.maxHeight = pin.maxHeight === null ? '' : `${pin.maxHeight}px`;
            form.style.overflowY = pin.maxHeight === null ? '' : 'auto';
            return true;
        });
        const stopListening = listenForPinMoves(form, vv, tracker.wake, slot);
        tracker.wake();

        return () => {
            stopListening();
            tracker.stop();
            if (lastWidth !== undefined) releaseForm(form);
        };
    }, [formRef, isDocked, isDraftScreen, isFocused, isFullscreen, isMobile]);

    React.useLayoutEffect(() => {
        if (isCapacitorApp() || !isIPadHomeScreenApp()) return;
        if (isDocked || (isMobile && (isFullscreen || isDraftScreen))) return;
        const vv = window.visualViewport;
        const form = formRef.current;
        if (!vv || !form) return;

        let lift = 0;
        const setLift = (next: number): boolean => {
            if (next === lift) return false;
            lift = next;
            form.style.top = next > 0 ? `${-next / mobileZoomScale()}px` : '';
            return true;
        };
        const tracker = createPinTracker(() => {
            if (!form.contains(document.activeElement)) {
                tracker.stop();
                return setLift(0);
            }
            const visibleBottom = Math.min(vv.offsetTop + vv.height, document.documentElement.clientHeight);
            const rect = form.getBoundingClientRect();
            const covered = Math.max(0, Math.ceil(rect.bottom + lift - visibleBottom));
            const fits = rect.top + lift - covered >= vv.offsetTop;
            return setLift(fits ? covered : 0);
        });
        const stopListening = listenForPinMoves(form, vv, tracker.wake);
        tracker.wake();

        return () => {
            stopListening();
            tracker.stop();
            form.style.top = '';
        };
    }, [formRef, isDocked, isDraftScreen, isFullscreen, isMobile]);
}
