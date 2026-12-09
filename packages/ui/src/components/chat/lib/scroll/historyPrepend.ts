import { onEachFrame } from '@/lib/timing/onEachFrame';
import type { ChatMessageEntry } from '../turns/types';

export const isOlderHistoryPrependCommit = (input: {
    previousOldestId: string | null;
    previousNewestId: string | null;
    currentOldestId: string | null;
    currentNewestId: string | null;
}): boolean => Boolean(
    input.previousOldestId
    && input.currentOldestId
    && input.currentOldestId !== input.previousOldestId
    && input.previousNewestId
    && input.currentNewestId
    && input.currentNewestId === input.previousNewestId,
);

export const hasInsertedBeforeKnownOldest = (
    previousOldestId: string | null,
    currentOldestId: string | null,
    messages: ChatMessageEntry[],
): boolean => {
    if (!previousOldestId || !currentOldestId || currentOldestId === previousOldestId) return false;
    return messages.some((message) => message.info.id === previousOldestId);
};

// external: https://bugs.webkit.org/show_bug.cgi?id=187449 iOS momentum scrolling can ignore scrollTop writes during prepend compensation.
const MOMENTUM_WATCHDOG_FRAMES = 20;
const MOMENTUM_WATCHDOG_TOLERANCE_PX = 4;

export const setScrollTopDefeatingMomentum = (container: HTMLElement, target: number) => {
    const previousOverflow = container.style.overflow;
    container.style.overflow = 'hidden';
    container.scrollTop = target;
    void container.scrollHeight;
    container.style.overflow = previousOverflow;
    container.scrollTop = target;

    let frames = 0;
    let cancelled = false;
    const stopWatching = onEachFrame(() => {
        if (cancelled) return false;
        if (container.scrollTop < target - MOMENTUM_WATCHDOG_TOLERANCE_PX) {
            container.scrollTop = target;
        }
        frames += 1;
        if (frames < MOMENTUM_WATCHDOG_FRAMES) return true;
        container.removeEventListener('touchstart', cancel);
        return false;
    });
    const cancel = () => {
        cancelled = true;
        stopWatching();
        container.removeEventListener('touchstart', cancel);
    };
    container.addEventListener('touchstart', cancel, { passive: true, once: true });
    return cancel;
};
