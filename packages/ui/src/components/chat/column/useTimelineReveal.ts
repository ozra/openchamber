import React from 'react';
import { isLayoutAnimating } from '@/lib/layoutAnimation';
import { peekMessageFocus } from '@/lib/router/messageFocus';
import { isWaitingPageRevealPending } from '@/sync/request-reveal';
import { readSessionScrollPosition } from '../lib/scroll/sessionScrollMemory';
import type { TimelineRevealGate } from '../timelineRevealGate';

const TIMELINE_SETTLE_STABLE_FRAMES = 2;
const TIMELINE_SETTLE_CAP_MS = 300;
const LATE_LAYOUT_CONTENT = [
    'iframe', 'img:not([hidden])', 'video', '[data-oc-media-source]',
    '[data-mermaid-render="ascii"]', '[data-chat-quote-pending]', '[data-waiting-page]',
].join(', ');

type SettledTimeline = {
    gate: TimelineRevealGate;
    sessionKey: string;
    width: number;
    height: number;
    scrollHeight: number;
};

export const useTimelineReveal = ({
    timelineRootRef,
    scrollRef,
    revealGate,
    showingTranscript,
    endPinningReleased,
    sessionId,
    sessionKey,
    reusableRecords,
}: {
    timelineRootRef: React.RefObject<HTMLDivElement | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    revealGate: TimelineRevealGate;
    showingTranscript: boolean;
    endPinningReleased: boolean;
    sessionId: string;
    sessionKey: string;
    reusableRecords: readonly unknown[] | null;
}): void => {
    const endPinningReleasedRef = React.useRef(endPinningReleased);
    endPinningReleasedRef.current = endPinningReleased;
    const recordsRef = React.useRef(reusableRecords);
    recordsRef.current = reusableRecords;
    const [settledTimelines] = React.useState(() => new WeakMap<readonly unknown[], WeakMap<HTMLElement, SettledTimeline>>());
    React.useLayoutEffect(() => {
        const root = timelineRootRef.current;
        if (!showingTranscript) {
            revealGate.reopen();
            return;
        }
        if (!root) return;
        root.setAttribute('data-timeline-reveal', 'pending');
        let finished = false;
        let timer: number | null = null;
        let frame: number | null = null;
        const reveal = () => {
            if (finished) return;
            finished = true;
            if (timer !== null) window.clearTimeout(timer);
            const scroller = scrollRef.current;
            const records = recordsRef.current;
            const previous = scroller && records ? settledTimelines.get(records)?.get(scroller) : undefined;
            if (previous && scroller
                && previous.gate !== revealGate
                && previous.sessionKey === sessionKey
                && !endPinningReleasedRef.current
                && revealGate.holds === 0
                && !isLayoutAnimating()
                && !window.location.hash
                && !readSessionScrollPosition(sessionKey)
                && !peekMessageFocus(sessionId)
                && !isWaitingPageRevealPending(sessionId)
                && previous.width === scroller.clientWidth
                && previous.height === scroller.clientHeight
                && previous.scrollHeight === scroller.scrollHeight
                && Math.abs(previous.scrollHeight - previous.height - scroller.scrollTop) <= 1
                && document.fonts?.status !== 'loading'
                && !scroller.querySelector(LATE_LAYOUT_CONTENT)
            ) {
                root.removeAttribute('data-timeline-reveal');
            }
            const startedAt = performance.now();
            let lastHeight = -1;
            let stableFrames = 0;
            const settle = () => {
                frame = null;
                const node = scrollRef.current;
                let height = -1;
                if (node) {
                    height = node.scrollHeight;
                    if (!endPinningReleasedRef.current) {
                        const end = height - node.clientHeight;
                        if (end - node.scrollTop > 1) node.scrollTop = end;
                    }
                }
                stableFrames = height === lastHeight ? stableFrames + 1 : 0;
                lastHeight = height;
                if (stableFrames < TIMELINE_SETTLE_STABLE_FRAMES && performance.now() - startedAt < TIMELINE_SETTLE_CAP_MS) {
                    frame = window.requestAnimationFrame(settle);
                    return;
                }
                const settledRecords = recordsRef.current;
                if (node && settledRecords) {
                    if (stableFrames >= TIMELINE_SETTLE_STABLE_FRAMES && !endPinningReleasedRef.current
                        && node.clientWidth > 0 && node.clientHeight > 0
                        && Math.abs(height - node.clientHeight - node.scrollTop) <= 1
                    ) {
                        let timelines = settledTimelines.get(settledRecords);
                        if (!timelines) {
                            timelines = new WeakMap();
                            settledTimelines.set(settledRecords, timelines);
                        }
                        timelines.set(node, {
                            gate: revealGate,
                            sessionKey,
                            width: node.clientWidth,
                            height: node.clientHeight,
                            scrollHeight: height,
                        });
                    } else {
                        settledTimelines.get(settledRecords)?.delete(node);
                    }
                }
                root.removeAttribute('data-timeline-reveal');
            };
            frame = window.requestAnimationFrame(settle);
        };
        queueMicrotask(() => {
            if (finished) return;
            revealGate.close();
            if (revealGate.holds === 0) {
                reveal();
                return;
            }
            revealGate.onEmpty = reveal;
            timer = window.setTimeout(reveal, revealGate.capMs);
        });
        return () => {
            finished = true;
            if (timer !== null) window.clearTimeout(timer);
            if (frame !== null) window.cancelAnimationFrame(frame);
            revealGate.onEmpty = null;
        };
    }, [revealGate, scrollRef, sessionId, sessionKey, settledTimelines, showingTranscript, timelineRootRef]);
};
