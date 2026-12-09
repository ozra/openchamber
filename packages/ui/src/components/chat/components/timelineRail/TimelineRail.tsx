import React from 'react';

import { Icon } from '@/components/icon/Icon';
import { useI18n, type I18nKey } from '@/lib/i18n';
import { afterDelay } from '@/lib/timing/afterDelay';
import { getToolLabelColorVar } from '@/lib/toolHelpers';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/stores/useUIStore';

import { useChatColumnActions } from '../../chatColumnSession';
import type { MessageListHandle, MessageListTimelineLayout } from '../../MessageList';
import { ConversationMap } from './ConversationMap';
import {
    conversationMapBlanketWidth,
    conversationMapShowsBoxes,
    resolveConversationMapExtentMetrics,
    type ConversationMapRoom,
} from './conversationMapVisibility';
import { resolveConversationMapMetrics } from './layoutConversationMap';
import {
    findRailSpanAt,
    layoutRailSpans,
    resolveRailMetrics,
    type PlacedRailSpan,
    type RailLayout,
    type RailMetrics,
    type RailRowGeometry,
} from './layoutRailSpans';
import { laneOfKind, projectRailSpans, type RailLane, type RailSpan, type RailSpanKind } from './projectRailSpans';
import { createRailFrameScheduler, flashMessageWhenShown } from './railScheduling';
import { observeRailSurface } from './railSurface';

export type TimelineRailMessageTarget = {
    turnId: string | null;
    messageId: string;
    reasoning: boolean;
};

type TimelineRailProps = {
    listRef: React.RefObject<MessageListHandle | null>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    activeTurnId: string | null;
    onSelectTurn: (turnId: string) => void;
    onSelectMessage: (target: TimelineRailMessageTarget) => void;
    canLoadEarlier: boolean;
    isLoadingOlder: boolean;
    onLoadEarlier: () => void;
};

const GUTTER_WIDTH_REM = 1.75;
const GUTTER_END_OFFSET_PX = 12;
const LANES_BY_INDEX: readonly RailLane[] = ['start', 'center', 'end'];
const CARD_EDGE_CLEARANCE = '2.5rem';
const BLANKET_FILL = 'color-mix(in srgb, var(--surface-background) 50%, transparent)';
const BLANKET_FADE = '4rem';
const LIST_HEADER_REM = 3;
const CARD_SHOW_DELAY_MS = 220;
const LAYOUT_MIN_INTERVAL_MS = 250;
const CARD_HIDE_DELAY_MS = 160;

const KIND_LABEL_KEYS = {
    user: 'chat.timelineRail.kind.user',
    agent: 'chat.timelineRail.kind.agent',
    reasoning: 'chat.timelineRail.kind.reasoning',
    system: 'chat.timelineRail.kind.system',
} satisfies Record<Exclude<RailSpanKind, 'tool'>, I18nKey>;

const spanColor = (span: RailSpan): string => {
    switch (span.kind) {
        case 'user':
        case 'agent':
            return 'var(--surface-foreground)';
        case 'reasoning':
            return 'var(--tools-label-thinking, var(--tools-title))';
        case 'tool':
            return getToolLabelColorVar(span.toolName ?? '');
        case 'system':
            return 'var(--timeline-rail-system)';
    }
};

const lanePitch = (metrics: RailMetrics): number => metrics.spanWidth + metrics.laneGap;
const lanesWidth = (metrics: RailMetrics): number => lanePitch(metrics) * 2 + metrics.spanWidth;
const laneOffset = (metrics: RailMetrics, lane: RailLane): number => LANES_BY_INDEX.indexOf(lane) * lanePitch(metrics);

const readRootFontPx = (): number => Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;

const readMetrics = (): RailMetrics => resolveRailMetrics(readRootFontPx(), window.devicePixelRatio);

const isSameMetrics = (a: RailMetrics, b: RailMetrics): boolean => (
    a.spanWidth === b.spanWidth && a.laneGap === b.laneGap && a.minLength === b.minLength && a.maxLength === b.maxLength
    && a.hitReach === b.hitReach && a.lanePenalty === b.lanePenalty && a.gapMax === b.gapMax && a.frameMinHeight === b.frameMinHeight
    && a.hairline === b.hairline
);

const isLiftedKind = (kind: RailSpanKind): boolean => kind === 'tool' || kind === 'reasoning';

type SpanStyle = React.CSSProperties & { '--rail-span-color'?: string };

const SPAN_PAINT = 'var(--rail-span-paint, var(--rail-span-color))';
const LIFT_CLASS = 'supports-[color:oklch(from_red_max(l,0.5)_c_h)]:[--rail-span-paint:oklch(from_var(--rail-span-color)_max(l,var(--timeline-rail-min-lightness,0))_c_h)]';

const spanStyle = (placed: PlacedRailSpan, metrics: RailMetrics): SpanStyle => {
    const color = spanColor(placed.span);
    const dash = metrics.spanWidth / 2;
    const { kind } = placed.span;
    return {
        top: placed.top,
        height: placed.length,
        insetInlineStart: laneOffset(metrics, laneOfKind(kind)),
        width: metrics.spanWidth,
        '--rail-span-color': color,
        background: kind === 'system'
            ? `repeating-linear-gradient(to bottom, ${SPAN_PAINT} 0 ${dash}px, transparent ${dash}px ${dash * 2}px)`
            : SPAN_PAINT,
        boxShadow: `0 0 0 ${metrics.hairline}px color-mix(in srgb, ${SPAN_PAINT} 45%, var(--surface-background))`,
    };
};

const overflowMarkerStyle = (placed: PlacedRailSpan, metrics: RailMetrics): SpanStyle => {
    const dot = Math.max(metrics.laneGap, metrics.spanWidth / 2);
    return {
        '--rail-span-color': spanColor(placed.span),
        top: placed.top + placed.length + metrics.laneGap,
        height: dot * 5,
        insetInlineStart: laneOffset(metrics, laneOfKind(placed.span.kind)) + (metrics.spanWidth - dot) / 2,
        width: dot,
        backgroundImage: `radial-gradient(circle, ${SPAN_PAINT} 45%, transparent 55%)`,
        backgroundSize: `${dot}px ${dot * 1.5}px`,
    };
};

const failedMarkerStyle = (placed: PlacedRailSpan, metrics: RailMetrics): React.CSSProperties => {
    const dot = Math.max(metrics.laneGap * 2, metrics.spanWidth * 0.6);
    return {
        top: placed.top + (placed.length - dot) / 2,
        height: dot,
        insetInlineStart: laneOffset(metrics, laneOfKind(placed.span.kind)) + metrics.spanWidth + metrics.laneGap,
        width: dot,
        background: 'var(--status-error)',
    };
};

const readRowGeometry = (layout: MessageListTimelineLayout, headerPx: number) => {
    const { state, rows } = layout;
    const rowRangeByEntry = new Map<string, { first: string; last: string }>();
    for (const row of rows) {
        const entryKey = row.entry.key;
        const range = rowRangeByEntry.get(entryKey);
        if (range) range.last = row.key;
        else rowRangeByEntry.set(entryKey, { first: row.key, last: row.key });
    }
    return (rowKey: string): RailRowGeometry | undefined => {
        const range = rowRangeByEntry.get(rowKey) ?? { first: rowKey, last: rowKey };
        const index = state.indexByKey(range.first);
        if (index === undefined) return undefined;
        const lastIndex = state.indexByKey(range.last) ?? index;
        const top = state.positionAtIndex(index);
        if (!Number.isFinite(top)) return undefined;
        const nextTop = state.positionAtIndex(lastIndex + 1);
        const size = Number.isFinite(nextTop)
            ? nextTop - top
            : state.positionAtIndex(lastIndex) - top + (state.sizeAtIndex(lastIndex) ?? 0);
        return { top: top + headerPx, size: Number.isFinite(size) ? Math.max(0, size) : 0 };
    };
};

const isSamePlacement = (previous: readonly PlacedRailSpan[], next: readonly PlacedRailSpan[]): boolean => {
    if (previous.length !== next.length) return false;
    for (let index = 0; index < next.length; index += 1) {
        const a = previous[index];
        const b = next[index];
        if (a.span !== b.span || Math.abs(a.top - b.top) > 0.25 || Math.abs(a.length - b.length) > 0.25) return false;
    }
    return true;
};

type RailSpanMarkProps = {
    id: string;
    label: string;
    style: SpanStyle;
    lifted: boolean;
    loud: boolean;
    overflowStyle: SpanStyle | undefined;
    failedStyle: React.CSSProperties | undefined;
    selected: boolean;
    current: boolean;
};

const RailSpanMark = React.memo(function RailSpanMark({ id, label, style, lifted, loud, overflowStyle, failedStyle, selected, current }: RailSpanMarkProps) {
    return (
        <>
            <div
                id={id}
                role="option"
                aria-selected={selected}
                aria-current={current ? 'true' : undefined}
                aria-label={label}
                className={cn(
                    'absolute rounded-full transition-opacity duration-150',
                    loud
                        ? 'opacity-100 group-data-[dimmed=true]/lanes:opacity-47'
                        : 'opacity-[var(--timeline-rail-rest-opacity,0.85)] group-data-[dimmed=true]/lanes:opacity-[calc(var(--timeline-rail-rest-opacity,0.85)*0.47)]',
                    'aria-selected:z-10 aria-selected:!opacity-100',
                    'aria-selected:[outline:var(--rail-ring)_solid_var(--surface-foreground)] aria-selected:[outline-offset:var(--rail-ring)]',
                    lifted && LIFT_CLASS,
                )}
                style={style}
            />
            {overflowStyle ? (
                <div
                    aria-hidden="true"
                    className={cn(
                        'absolute opacity-[var(--timeline-rail-rest-opacity,0.85)] transition-opacity duration-150 group-data-[dimmed=true]/lanes:opacity-[calc(var(--timeline-rail-rest-opacity,0.85)*0.47)]',
                        lifted && LIFT_CLASS,
                    )}
                    style={overflowStyle}
                />
            ) : null}
            {failedStyle ? (
                <div
                    aria-hidden="true"
                    className="absolute rounded-full opacity-100 transition-opacity duration-150 group-data-[dimmed=true]/lanes:opacity-47"
                    style={failedStyle}
                />
            ) : null}
        </>
    );
});

export function TimelineRail({
    listRef,
    scrollRef,
    activeTurnId,
    onSelectTurn,
    onSelectMessage,
    canLoadEarlier,
    isLoadingOlder,
    onLoadEarlier,
}: TimelineRailProps) {
    const { t, direction } = useI18n();
    const idPrefix = React.useId();
    const { pinned } = useChatColumnActions();
    const setPromptNavigatorPanelOpen = useUIStore((state) => state.setPromptNavigatorPanelOpen);
    const conversationMapVisibility = useUIStore((state) => state.conversationMapVisibility);

    const trackRef = React.useRef<HTMLDivElement | null>(null);
    const frameRef = React.useRef<HTMLDivElement | null>(null);
    const lanesRef = React.useRef<HTMLDivElement | null>(null);
    const [placed, setPlaced] = React.useState<PlacedRailSpan[]>([]);
    const placedRef = React.useRef(placed);
    placedRef.current = placed;
    const [metrics, setMetrics] = React.useState(readMetrics);
    const metricsRef = React.useRef(metrics);
    metricsRef.current = metrics;
    const [mapMetrics, setMapMetrics] = React.useState(() => resolveConversationMapMetrics(readRootFontPx()));
    const [mapExtentMetrics, setMapExtentMetrics] = React.useState(() => resolveConversationMapExtentMetrics(readRootFontPx()));
    const [railHeight, setRailHeight] = React.useState(0);
    const toRailRef = React.useRef<RailLayout['toRail'] | null>(null);
    const [highlightedIndex, setHighlightedIndex] = React.useState<number | null>(null);
    const [railHovered, setRailHovered] = React.useState(false);
    const highlightedIndexRef = React.useRef(highlightedIndex);
    highlightedIndexRef.current = highlightedIndex;
    const [isNarrowGutter, setIsNarrowGutter] = React.useState(false);
    const [mapRoom, setMapRoom] = React.useState<ConversationMapRoom | null>(null);

    const observeRoom = React.useCallback((nav: HTMLElement | null) => {
        const container = nav?.parentElement;
        if (!container) return;
        const measure = () => {
            const column = container.querySelector('.chat-message-column');
            if (!column) {
                setIsNarrowGutter(false);
                setMapRoom(null);
                return;
            }
            const containerRect = container.getBoundingClientRect();
            const columnRect = column.getBoundingClientRect();
            const fullGutterLeft = containerRect.right - GUTTER_END_OFFSET_PX - GUTTER_WIDTH_REM * readRootFontPx();
            setIsNarrowGutter(columnRect.right > fullGutterLeft);
            const track = trackRef.current;
            const trackWidth = track ? track.getBoundingClientRect().width : GUTTER_WIDTH_REM * readRootFontPx();
            const railStartEdge = direction === 'rtl'
                ? containerRect.left + GUTTER_END_OFFSET_PX + trackWidth
                : containerRect.right - GUTTER_END_OFFSET_PX - trackWidth;
            const room = Math.round(direction === 'rtl'
                ? columnRect.left - railStartEdge
                : railStartEdge - columnRect.right);
            setMapRoom((previous) => (
                previous && previous.available === room && previous.viewportWidth === window.innerWidth
                    ? previous
                    : { available: room, viewportWidth: window.innerWidth }
            ));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(container);
        if (scrollRef.current) observer.observe(scrollRef.current);
        if (trackRef.current) observer.observe(trackRef.current);
        return () => observer.disconnect();
    }, [direction, scrollRef]);

    const updateFrame = React.useCallback(() => {
        const node = scrollRef.current;
        const track = trackRef.current;
        const frame = frameRef.current;
        const toRail = toRailRef.current;
        if (!node || !track || !frame || !toRail) return;
        const start = toRail(node.scrollTop);
        const height = Math.max(metricsRef.current.frameMinHeight, toRail(node.scrollTop + node.clientHeight) - start);
        const top = Math.min(start, track.clientHeight - height);
        frame.style.transform = `translateY(${Math.max(0, top)}px)`;
        frame.style.height = `${height}px`;
    }, [scrollRef]);

    const activeTurnIdRef = React.useRef(activeTurnId);
    activeTurnIdRef.current = activeTurnId;
    const focusKeyboardRail = React.useCallback((spans: readonly PlacedRailSpan[]) => {
        const track = trackRef.current;
        if (!track || track === document.activeElement || spans.length === 0) return;
        if (pinned || !useUIStore.getState().isPromptNavigatorPanelOpen) return;
        track.focus();
        const active = spans.findIndex((entry) => entry.span.turnId === activeTurnIdRef.current);
        setHighlightedIndex((current) => current ?? (active >= 0 ? active : spans.length - 1));
    }, [pinned]);

    const refreshLayout = React.useCallback(() => {
        const layout = listRef.current?.getTimelineLayout?.();
        const node = scrollRef.current;
        const track = trackRef.current;
        if (!layout || !node || !track) return;
        const nextMetrics = readMetrics();
        if (!isSameMetrics(metricsRef.current, nextMetrics)) {
            metricsRef.current = nextMetrics;
            setMetrics(nextMetrics);
            const nextRootFontPx = readRootFontPx();
            setMapMetrics(resolveConversationMapMetrics(nextRootFontPx));
            setMapExtentMetrics(resolveConversationMapExtentMetrics(nextRootFontPx));
        }
        const { placed: next, toRail } = layoutRailSpans({
            spans: projectRailSpans(layout.entries, useUIStore.getState().showReasoningTraces),
            rowGeometry: readRowGeometry(layout, LIST_HEADER_REM * readRootFontPx()),
            contentHeight: node.scrollHeight,
            railHeight: track.clientHeight,
            metrics: metricsRef.current,
        });
        toRailRef.current = toRail;
        setRailHeight(track.clientHeight);
        if (!isSamePlacement(placedRef.current, next)) {
            const current = highlightedIndexRef.current;
            const highlightedId = current === null ? undefined : placedRef.current[current]?.span.spanId;
            setPlaced(next);
            if (highlightedId !== undefined) {
                const at = next.findIndex((entry) => entry.span.spanId === highlightedId);
                setHighlightedIndex(at >= 0 ? at : null);
            }
        }
        focusKeyboardRail(next);
        updateFrame();
    }, [focusKeyboardRail, listRef, scrollRef, updateFrame]);

    const layoutScheduler = React.useMemo(() => createRailFrameScheduler(refreshLayout, LAYOUT_MIN_INTERVAL_MS), [refreshLayout]);
    const frameScheduler = React.useMemo(() => createRailFrameScheduler(updateFrame), [updateFrame]);
    const cancelFlashRef = React.useRef<(() => void) | undefined>(undefined);
    const showTimerRef = React.useRef<(() => void) | undefined>(undefined);
    const hideTimerRef = React.useRef<(() => void) | undefined>(undefined);
    const pointerRef = React.useRef<{ x: number; y: number } | null>(null);
    const cancelShow = React.useCallback(() => {
        showTimerRef.current?.();
        showTimerRef.current = undefined;
    }, []);
    const cancelHide = React.useCallback(() => {
        hideTimerRef.current?.();
        hideTimerRef.current = undefined;
    }, []);

    const closeKeyboardNav = React.useCallback(() => {
        if (!pinned) setPromptNavigatorPanelOpen(false);
    }, [pinned, setPromptNavigatorPanelOpen]);

    const attachTrack = React.useCallback((track: HTMLDivElement | null) => {
        trackRef.current = track;
        if (!track) return;
        const stopObserving = observeRailSurface({
            track,
            scroller: scrollRef.current,
            list: listRef.current,
            scheduleLayout: layoutScheduler.schedule,
            scheduleFrame: frameScheduler.schedule,
        });
        const unsubscribe = useUIStore.subscribe((state, previous) => {
            if (state.showReasoningTraces !== previous.showReasoningTraces) layoutScheduler.schedule();
            if (state.isPromptNavigatorPanelOpen && !previous.isPromptNavigatorPanelOpen) {
                focusKeyboardRail(placedRef.current);
            }
        });
        focusKeyboardRail(placedRef.current);
        return () => {
            trackRef.current = null;
            stopObserving();
            unsubscribe();
            layoutScheduler.cancel();
            frameScheduler.cancel();
            cancelFlashRef.current?.();
            cancelShow();
            cancelHide();
            closeKeyboardNav();
        };
    }, [cancelHide, cancelShow, closeKeyboardNav, focusKeyboardRail, frameScheduler, layoutScheduler, listRef, scrollRef]);

    const spanIndexAt = React.useCallback((clientX: number, clientY: number): number => {
        const lanes = lanesRef.current;
        if (!lanes) return -1;
        const rect = lanes.getBoundingClientRect();
        const fromStart = direction === 'rtl' ? rect.right - clientX : clientX - rect.left;
        const current = metricsRef.current;
        const laneIndex = Math.max(0, Math.min(LANES_BY_INDEX.length - 1, Math.round((fromStart - current.spanWidth / 2) / lanePitch(current))));
        return findRailSpanAt(placedRef.current, clientY - rect.top, LANES_BY_INDEX[laneIndex], current);
    }, [direction]);

    const highlightAt = React.useCallback((clientX: number, clientY: number) => {
        const index = spanIndexAt(clientX, clientY);
        setHighlightedIndex(index >= 0 ? index : null);
    }, [spanIndexAt]);

    const handlePointerMove = React.useCallback((event: React.MouseEvent<HTMLDivElement>) => {
        cancelHide();
        pointerRef.current = { x: event.clientX, y: event.clientY };
        if (railHovered) {
            highlightAt(event.clientX, event.clientY);
            return;
        }
        if (!showTimerRef.current) {
            showTimerRef.current = afterDelay(CARD_SHOW_DELAY_MS, () => {
                showTimerRef.current = undefined;
                const pointer = pointerRef.current;
                if (!pointer) return;
                setRailHovered(true);
                highlightAt(pointer.x, pointer.y);
            });
        }
    }, [cancelHide, highlightAt, railHovered]);

    const handlePointerLeave = React.useCallback(() => {
        pointerRef.current = null;
        cancelShow();
        cancelHide();
        hideTimerRef.current = afterDelay(CARD_HIDE_DELAY_MS, () => {
            hideTimerRef.current = undefined;
            setRailHovered(false);
            setHighlightedIndex(null);
        });
    }, [cancelHide, cancelShow]);

    const selectSpan = React.useCallback((index: number) => {
        const target = placedRef.current[index]?.span;
        if (!target) return;
        if (target.opensTurn && target.turnId) onSelectTurn(target.turnId);
        else onSelectMessage({ turnId: target.turnId, messageId: target.messageId, reasoning: target.kind === 'reasoning' });
        const scroller = scrollRef.current;
        if (scroller) {
            cancelFlashRef.current?.();
            cancelFlashRef.current = flashMessageWhenShown(scroller, target.messageId);
        }
        cancelShow();
        setHighlightedIndex(null);
        closeKeyboardNav();
        trackRef.current?.blur();
    }, [cancelShow, closeKeyboardNav, onSelectMessage, onSelectTurn, scrollRef]);

    const handleMouseDown = React.useCallback((event: React.MouseEvent<HTMLDivElement>) => {
        event.preventDefault();
    }, []);

    const handleClick = React.useCallback((event: React.MouseEvent<HTMLDivElement>) => {
        const index = spanIndexAt(event.clientX, event.clientY);
        if (index >= 0) selectSpan(index);
    }, [selectSpan, spanIndexAt]);

    const activeIndex = React.useMemo(() => {
        if (!activeTurnId) return -1;
        return placed.findIndex((entry) => entry.span.turnId === activeTurnId);
    }, [activeTurnId, placed]);

    const handleKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
        const spans = placedRef.current;
        if (spans.length === 0) return;
        const current = highlightedIndexRef.current ?? (activeIndex >= 0 ? activeIndex : spans.length - 1);
        const moveTo = (index: number) => setHighlightedIndex(Math.max(0, Math.min(spans.length - 1, index)));
        const findPrompt = (step: 1 | -1): number => {
            for (let index = current + step; index >= 0 && index < spans.length; index += step) {
                if (spans[index].span.kind === 'user') return index;
            }
            return current;
        };
        switch (event.key) {
            case 'ArrowUp':
            case 'ArrowDown':
                event.preventDefault();
                moveTo(current + (event.key === 'ArrowUp' ? -1 : 1));
                return;
            case 'PageUp':
            case 'PageDown':
                event.preventDefault();
                moveTo(findPrompt(event.key === 'PageUp' ? -1 : 1));
                return;
            case 'Home':
                event.preventDefault();
                moveTo(0);
                return;
            case 'End':
                event.preventDefault();
                moveTo(spans.length - 1);
                return;
            case 'Enter':
            case ' ':
                event.preventDefault();
                selectSpan(current);
                return;
            case 'Escape':
                event.preventDefault();
                setHighlightedIndex(null);
                closeKeyboardNav();
                trackRef.current?.blur();
        }
    }, [activeIndex, closeKeyboardNav, selectSpan]);

    const handleBlur = React.useCallback(() => {
        cancelShow();
        setHighlightedIndex(null);
        closeKeyboardNav();
    }, [cancelShow, closeKeyboardNav]);

    const kindLabel = React.useCallback((span: RailSpan): string => (
        span.kind === 'tool' ? span.toolName ?? '' : t(KIND_LABEL_KEYS[span.kind])
    ), [t]);
    const emptyPreviewLabel = t('chat.timeline.noTextContent');
    const loadEarlierLabel = t('chat.history.loadOlder');
    const highlighted = highlightedIndex !== null ? placed[highlightedIndex] : undefined;
    const optionId = React.useCallback((span: RailSpan) => `${idPrefix}-span-${span.spanId}`, [idPrefix]);

    const marks = React.useMemo(() => placed.map((entry) => ({
        key: entry.span.spanId,
        id: optionId(entry.span),
        label: t('chat.timelineRail.spanLabel', { kind: kindLabel(entry.span), preview: entry.span.preview || emptyPreviewLabel }),
        style: spanStyle(entry, metrics),
        lifted: isLiftedKind(entry.span.kind),
        loud: entry.span.kind === 'system',
        overflowStyle: entry.overflows ? overflowMarkerStyle(entry, metrics) : undefined,
        failedStyle: entry.span.toolFailed ? failedMarkerStyle(entry, metrics) : undefined,
    })), [emptyPreviewLabel, kindLabel, metrics, optionId, placed, t]);
    const lanesStyle = React.useMemo<React.CSSProperties & Record<'--rail-ring', string>>(() => ({
        width: lanesWidth(metrics),
        '--rail-ring': `${metrics.laneGap}px`,
    }), [metrics]);

    const mapLayer = React.useMemo(() => ({
        boxes: conversationMapShowsBoxes(conversationMapVisibility, mapRoom, mapExtentMetrics),
        blanketWidth: conversationMapBlanketWidth(conversationMapVisibility, mapRoom, mapExtentMetrics),
    }), [conversationMapVisibility, mapExtentMetrics, mapRoom]);
    const showMapBoxes = (railHovered || highlighted !== undefined) && mapLayer.boxes && placed.length > 0;
    const mapBlanketWidth = showMapBoxes ? mapLayer.blanketWidth : null;

    return (
        <nav
            ref={observeRoom}
            aria-label={t('chat.timelineRail.aria')}
            className="pointer-events-none absolute inset-y-3 z-20 flex flex-col items-end"
            style={{ insetInlineEnd: GUTTER_END_OFFSET_PX }}
        >
            {canLoadEarlier ? (
                <button
                    type="button"
                    tabIndex={-1}
                    className={cn(
                        'pointer-events-auto mb-1.5 flex size-5 shrink-0 items-center justify-center rounded-full',
                        'text-muted-foreground transition-colors',
                        'hover:bg-interactive-hover/60 hover:text-foreground',
                        isLoadingOlder ? 'cursor-wait opacity-70' : undefined,
                    )}
                    aria-label={loadEarlierLabel}
                    title={loadEarlierLabel}
                    disabled={isLoadingOlder}
                    onClick={(event) => {
                        event.stopPropagation();
                        if (!isLoadingOlder) onLoadEarlier();
                    }}
                >
                    {isLoadingOlder ? (
                        <Icon name="loader-4" className="size-3.5 animate-spin" />
                    ) : (
                        <Icon name="arrow-up-s" className="size-3.5" />
                    )}
                </button>
            ) : null}
            <div
                ref={attachTrack}
                role="listbox"
                tabIndex={-1}
                aria-activedescendant={highlighted ? optionId(highlighted.span) : undefined}
                className="pointer-events-auto relative min-h-0 flex-1 cursor-default outline-none"
                style={{ width: isNarrowGutter ? lanesWidth(metrics) : `${GUTTER_WIDTH_REM}rem` }}
                onMouseDown={handleMouseDown}
                onMouseMove={handlePointerMove}
                onMouseLeave={handlePointerLeave}
                onClick={handleClick}
                onKeyDown={handleKeyDown}
                onBlur={handleBlur}
            >
                <div
                    ref={lanesRef}
                    data-dimmed={highlighted ? 'true' : undefined}
                    className="group/lanes pointer-events-none absolute inset-y-0 inset-e-0"
                    style={lanesStyle}
                >
                    {marks.map((mark, index) => (
                        <RailSpanMark
                            key={mark.key}
                            id={mark.id}
                            label={mark.label}
                            style={mark.style}
                            lifted={mark.lifted}
                            loud={mark.loud}
                            overflowStyle={mark.overflowStyle}
                            failedStyle={mark.failedStyle}
                            selected={index === highlightedIndex}
                            current={index === activeIndex}
                        />
                    ))}
                </div>
                <div
                    ref={frameRef}
                    aria-hidden="true"
                    className={cn(
                        'pointer-events-none absolute top-0 rounded-sm',
                        'border border-[var(--surface-foreground)]/30 bg-[var(--surface-foreground)]/[0.06]',
                    )}
                    style={{
                        insetInlineEnd: -metrics.laneGap,
                        width: lanesWidth(metrics) + metrics.laneGap * 2,
                    }}
                />
                {mapBlanketWidth !== null ? (
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 inset-e-full z-10"
                        style={{
                            width: `calc(${mapBlanketWidth}px + ${BLANKET_FADE})`,
                            background: `linear-gradient(to ${direction === 'rtl' ? 'left' : 'right'}, transparent, ${BLANKET_FILL} ${BLANKET_FADE})`,
                        }}
                    />
                ) : null}
                {showMapBoxes ? (
                    <ConversationMap
                        placed={placed}
                        railHeight={railHeight}
                        metrics={mapMetrics}
                        emptyPreviewLabel={emptyPreviewLabel}
                    />
                ) : null}
                {highlighted ? (
                    <div
                        aria-hidden="true"
                        className={cn(
                            'pointer-events-none absolute inset-e-full z-30 me-3 -translate-y-1/2',
                            'w-[min(20rem,calc(100vw-6rem))] rounded-xl px-3 py-2',
                            'border border-edge-muted bg-[color-mix(in_srgb,var(--surface-elevated)_92%,transparent)]',
                        )}
                        style={{ top: `clamp(${CARD_EDGE_CLEARANCE}, ${highlighted.top + highlighted.length / 2}px, calc(100% - ${CARD_EDGE_CLEARANCE}))` }}
                    >
                        <div className="flex items-center gap-1.5 typography-meta text-muted-foreground">
                            <span
                                className="block size-2 shrink-0 rounded-full"
                                style={{ background: spanColor(highlighted.span) }}
                            />
                            <span className="truncate">{kindLabel(highlighted.span)}</span>
                        </div>
                        <div
                            className={cn(
                                'mt-0.5 line-clamp-3 [overflow-wrap:anywhere] typography-meta',
                                highlighted.span.preview ? 'text-foreground' : 'text-muted-foreground',
                            )}
                            dir="auto"
                        >
                            {highlighted.span.preview || emptyPreviewLabel}
                        </div>
                    </div>
                ) : null}
            </div>
        </nav>
    );
}
