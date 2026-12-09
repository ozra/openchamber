import type { MessageListHandle } from '../../MessageList';

const WHEEL_LINE_PX = 20;

export function observeRailSurface({
    track,
    scroller,
    list,
    scheduleLayout,
    scheduleFrame,
}: {
    track: HTMLElement;
    scroller: HTMLElement | null;
    list: MessageListHandle | null;
    scheduleLayout: () => void;
    scheduleFrame: () => void;
}): () => void {
    const releases: (() => void)[] = [];
    const state = list?.getTimelineLayout?.()?.state;
    if (state) {
        releases.push(state.listen('lastPositionUpdate', scheduleLayout));
        releases.push(state.listen('totalSize', scheduleLayout));
    }
    const unsubscribe = list?.subscribeTimelineLayout?.(scheduleLayout);
    if (unsubscribe) releases.push(unsubscribe);
    const layoutObserver = new ResizeObserver(scheduleLayout);
    layoutObserver.observe(track);
    if (scroller) {
        scroller.addEventListener('scroll', scheduleFrame, { passive: true });
        const handleWheel = (event: WheelEvent) => {
            event.preventDefault();
            scroller.dispatchEvent(new WheelEvent('wheel', {
                deltaX: event.deltaX,
                deltaY: event.deltaY,
                deltaMode: event.deltaMode,
                clientX: event.clientX,
                clientY: event.clientY,
            }));
            const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE
                ? WHEEL_LINE_PX
                : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? scroller.clientHeight : 1;
            scroller.scrollBy({ top: event.deltaY * unit });
        };
        track.addEventListener('wheel', handleWheel, { passive: false });
        releases.push(() => {
            scroller.removeEventListener('scroll', scheduleFrame);
            track.removeEventListener('wheel', handleWheel);
        });
    }
    window.addEventListener('resize', scheduleLayout);
    scheduleLayout();
    return () => {
        window.removeEventListener('resize', scheduleLayout);
        layoutObserver.disconnect();
        for (const release of releases) release();
    };
}
