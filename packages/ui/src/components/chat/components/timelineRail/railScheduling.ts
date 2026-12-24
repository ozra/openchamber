import { afterDelay } from '@/lib/timing/afterDelay';
import { onEachFrame } from '@/lib/timing/onEachFrame';
import { findRailTarget } from '../../timeline/railTarget';

export function createRailFrameScheduler(run: () => void, minIntervalMs = 0) {
    let lastRunAt = 0;
    let cancelPending: (() => void) | undefined;
    return {
        schedule() {
            if (cancelPending) return;
            const scheduleFrame = () => {
                cancelPending = onEachFrame(() => {
                    cancelPending = undefined;
                    lastRunAt = performance.now();
                    run();
                    return false;
                });
            };
            const wait = lastRunAt + minIntervalMs - performance.now();
            if (wait > 0) cancelPending = afterDelay(wait, scheduleFrame);
            else scheduleFrame();
        },
        cancel() {
            cancelPending?.();
            cancelPending = undefined;
            lastRunAt = 0;
        },
    };
}

export function flashMessageWhenShown(scroller: HTMLElement, messageId: string, partId?: string): () => void {
    let frames = 0;
    let flashed: HTMLElement | undefined;
    let cancelTint: (() => void) | undefined;
    const removeTint = () => {
        flashed?.removeAttribute('data-message-link-target');
        flashed?.removeAttribute('data-rail-flash');
        flashed = undefined;
    };
    const cancelFrame = onEachFrame(() => {
        const element = findRailTarget(scroller, messageId, partId);
        if (element) {
            const rect = element.getBoundingClientRect();
            const view = scroller.getBoundingClientRect();
            if (rect.bottom > view.top && rect.top < view.bottom) {
                const attribute = element.hasAttribute('data-message-id') ? 'data-message-link-target' : 'data-rail-flash';
                element.removeAttribute(attribute);
                void element.offsetWidth;
                element.setAttribute(attribute, '');
                flashed = element;
                cancelTint = afterDelay(1200, removeTint);
                return false;
            }
        }
        frames += 1;
        return frames < 90;
    });
    return () => {
        cancelFrame();
        cancelTint?.();
        removeTint();
    };
}
