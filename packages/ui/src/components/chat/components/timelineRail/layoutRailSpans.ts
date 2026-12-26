import type { TimelineRow } from '../../lib/turns/timelineRows';
import { laneOfKind, type RailLane, type RailSpan } from './projectRailSpans';
import { MOBILE_TIMELINE_WIDTH } from './chatRailKind';

export const RAIL_SPAN_CONTENT_CUTOFF = 10_000;

const RAIL_SIZES_REM = {
    spanWidth: 0.3125,
    laneGap: 0.09375,
    minLength: 0.3125,
    maxLength: 1.75,
    hitReach: 0.5,
    lanePenalty: 0.375,
    gapMax: 0.4375,
    frameMinHeight: 0.375,
};

export type RailMetrics = { readonly [Key in keyof typeof RAIL_SIZES_REM]: number } & {
    readonly hairline: number;
};

export const resolveRailMetrics = (rootFontPx: number, devicePixelRatio: number, isMobile = false, mobileWidth: number = MOBILE_TIMELINE_WIDTH.default): RailMetrics => {
    const ratio = devicePixelRatio > 0 ? devicePixelRatio : 1;
    const toPx = (rem: number) => Math.max(1, Math.round(rem * rootFontPx * ratio)) / ratio;
    const laneGap = isMobile ? Math.max(1, Math.round(mobileWidth * ratio / 9)) / ratio : toPx(RAIL_SIZES_REM.laneGap);
    return {
        spanWidth: isMobile ? (mobileWidth - 4 * laneGap) / 3 : toPx(RAIL_SIZES_REM.spanWidth),
        laneGap,
        minLength: toPx(RAIL_SIZES_REM.minLength),
        maxLength: toPx(RAIL_SIZES_REM.maxLength),
        hitReach: toPx(RAIL_SIZES_REM.hitReach),
        lanePenalty: toPx(isMobile ? 0.0625 : RAIL_SIZES_REM.lanePenalty),
        gapMax: toPx(RAIL_SIZES_REM.gapMax),
        frameMinHeight: toPx(RAIL_SIZES_REM.frameMinHeight),
        hairline: 1 / ratio,
    };
};

const LOG_CUTOFF = Math.log1p(RAIL_SPAN_CONTENT_CUTOFF);
const LANE_INDEX = { start: 0, center: 1, end: 2 } satisfies Record<RailLane, number>;
const SCALE_SEARCH_STEPS = 40;
const OVERLAP_SHRINK_MAX = 0.3;
const FILL_TOLERANCE_PX = 0.5;

export const failureDot = (metrics: RailMetrics, isMobile: boolean) => {
    const size = Math.max(metrics.laneGap * 2, metrics.spanWidth * 0.6);
    const offset = isMobile ? (metrics.spanWidth - size) / 2 : metrics.spanWidth + metrics.laneGap;
    return { size, offset };
};

export const resolveSpanLength = (contentChars: number, metrics: RailMetrics): number => {
    const chars = Math.max(0, Math.min(contentChars, RAIL_SPAN_CONTENT_CUTOFF));
    const ratio = Math.log1p(chars) / LOG_CUTOFF;
    return metrics.minLength + ratio * (metrics.maxLength - metrics.minLength);
};

export interface RailRowGeometry {
    top: number;
    size: number;
}

export interface PlacedRailSpan {
    span: RailSpan;
    top: number;
    length: number;
    overflows: boolean;
}

export interface RailLayout {
    placed: PlacedRailSpan[];
    toRail: (contentY: number) => number;
}

interface LayoutRailSpansInput {
    spans: readonly RailSpan[];
    rows: readonly TimelineRow[];
    rowGeometry: (key: string, scope: 'entry' | 'row') => RailRowGeometry | undefined;
    contentHeight: number;
    railHeight: number;
    metrics: RailMetrics;
}

interface ContentSpan {
    span: RailSpan;
    contentY: number;
    frameY: number;
    length: number;
}

interface Anchor {
    content: number;
    rail: number;
    textEnd?: number;
}

const EMPTY_LAYOUT: RailLayout = { placed: [], toRail: () => 0 };

const renderedRows = (spans: readonly RailSpan[], rows: readonly TimelineRow[]) => {
    const messages = new Map<string, string>();
    const cuts = new Map<string, Map<string, { start?: string; continuation?: string }>>();
    const folds = new Map<string, string>();
    const continuations = new Set<string>();
    const boundary = (messageId: string, partId: string) => {
        let parts = cuts.get(messageId);
        if (!parts) {
            parts = new Map();
            cuts.set(messageId, parts);
        }
        const cut = parts.get(partId) ?? {};
        parts.set(partId, cut);
        return cut;
    };
    for (const row of rows) {
        if (row.kind === 'turn-message') {
            const from = row.slice?.from;
            if (!from) messages.set(row.messageId, row.key);
            else if (from.offset === 0) boundary(row.messageId, from.partId).start = row.key;
            else {
                boundary(row.messageId, from.partId).continuation = row.key;
                continuations.add(row.key);
            }
        } else if (row.kind === 'turn-group' && !row.open) {
            for (const id of row.messageIds) {
                if (!messages.has(id)) messages.set(id, row.key);
            }
            const first = row.parts[0];
            if (first) boundary(first.messageID, first.id).start = row.key;
        } else if (row.kind === 'turn-fold' || row.kind === 'turn-line' || row.kind === 'earlier-lines') {
            folds.set(row.entry.key, row.key);
        }
    }

    let key = '';
    const keys = spans.map((span, index) => {
        const first = span.messageId !== spans[index - 1]?.messageId;
        const cut = span.partId ? cuts.get(span.messageId)?.get(span.partId) : undefined;
        if (first) {
            const fold = span.opensTurn ? undefined : folds.get(span.rowKey);
            key = messages.get(span.messageId) ?? cut?.start ?? fold ?? span.rowKey;
        } else if (cut?.start) key = cut.start;
        if (cut?.continuation) {
            const start = key;
            key = cut.continuation;
            return start;
        }
        return key;
    });
    return { keys, continuations };
};

const spanOffsets = (
    spans: readonly RailSpan[],
    rowGeometry: LayoutRailSpansInput['rowGeometry'],
    rendered?: ReturnType<typeof renderedRows>,
): Array<number | undefined> => {
    const offsets: Array<number | undefined> = [];
    const keyAt = (index: number) => rendered ? rendered.keys[index] : spans[index].rowKey;
    let index = 0;
    while (index < spans.length) {
        const rowKey = keyAt(index);
        let end = index;
        let rowWeight = 0;
        let textWeight = 0;
        while (end < spans.length && keyAt(end) === rowKey) {
            rowWeight += spans[end].rowWeight;
            if (spans[end].kind === 'assistant') textWeight += spans[end].rowWeight;
            end += 1;
        }
        const row = rowGeometry(rowKey, rendered ? 'row' : 'entry');
        if (row && rowWeight > 0) {
            let offset = rendered?.continuations.has(rowKey) ? Math.max(0, row.size - rowWeight) : 0;
            const extra = rendered && textWeight > 0 ? Math.max(0, row.size - offset - rowWeight) : 0;
            const pxPerWeight = (row.size - offset - extra) / rowWeight;
            for (let at = index; at < end; at += 1) {
                offsets[at] = row.top + offset;
                offset += spans[at].rowWeight * pxPerWeight;
                if (extra && spans[at].kind === 'assistant') offset += extra * spans[at].rowWeight / textWeight;
            }
        }
        index = end;
    }
    return offsets;
};

const stackSpans = (located: readonly ContentSpan[], contentHeight: number, scale: number, gapMax: number) => {
    const tops: number[] = [];
    let previousY = 0;
    let previousTop = 0;
    let paintedEnd = 0;
    const advance = (contentY: number): number => {
        const natural = previousTop + (contentY - previousY) * scale;
        return natural - paintedEnd <= gapMax ? natural : paintedEnd + gapMax;
    };
    for (const entry of located) {
        const top = advance(entry.contentY);
        tops.push(top);
        previousY = entry.contentY;
        previousTop = top;
        paintedEnd = Math.max(paintedEnd, top + entry.length);
    }
    const end = advance(contentHeight);
    return { tops, end, total: Math.max(end, paintedEnd) };
};

const shrinkLaneOverlaps = (placed: PlacedRailSpan[], metrics: RailMetrics): void => {
    const lastInLane: Array<PlacedRailSpan | undefined> = [];
    for (const entry of placed) {
        const lane = LANE_INDEX[laneOfKind(entry.span.kind)];
        const previous = lastInLane[lane];
        if (previous) {
            const room = entry.top - previous.top;
            if (previous.length > room) {
                const floor = Math.max(previous.length * (1 - OVERLAP_SHRINK_MAX), metrics.spanWidth, metrics.minLength);
                previous.length = Math.min(previous.length, Math.max(room, floor));
            }
        }
        lastInLane[lane] = entry;
    }
};

const orderSpanEdges = (placed: PlacedRailSpan[], height: number, metrics: RailMetrics): void => {
    if (placed.length < 2 || height <= metrics.minLength) return;
    const minimumStep = Math.min(metrics.hairline, height - metrics.minLength) / placed.length;
    const bounds: { latestTop: number; end: number; step: number; pitch: number }[] = [];
    for (let i = placed.length - 1; i >= 0; i--) {
        const { top, length } = placed[i];
        const next = bounds[i + 1];
        const gap = i > 0 ? top - placed[i - 1].top : 0;
        const step = Math.min(metrics.hairline, Math.max(minimumStep, gap / 2));
        const pitch = Math.max(step, Math.min(gap, metrics.minLength));
        const end = next ? next.end - next.step : height;
        const shortest = Math.max(metrics.minLength, length * (1 - OVERLAP_SHRINK_MAX));
        const room = Math.min(end, top + metrics.maxLength) - shortest;
        const latestTop = next ? Math.min(room, next.latestTop - next.step) : room;
        bounds[i] = { latestTop, end, step, pitch };
    }

    for (let i = 0; i < placed.length; i++) {
        const entry = placed[i];
        const previous = placed[i - 1];
        const { latestTop, end, step, pitch } = bounds[i];
        const earliest = previous ? previous.top + step : entry.top;
        const preferred = previous ? previous.top + pitch : entry.top;
        const neededEnd = previous ? previous.top + previous.length + step : 0;
        const shifted = Math.min(latestTop, Math.max(preferred, neededEnd - entry.length));
        const localEnd = entry.top + metrics.maxLength;
        entry.top = Math.min(end - metrics.minLength, Math.max(entry.top, earliest, shifted));
        const desired = Math.min(entry.length, localEnd - entry.top);
        entry.length = Math.min(end - entry.top, Math.max(metrics.minLength, desired, neededEnd - entry.top));
    }
};

const interpolate = (anchors: readonly Anchor[]) => (contentY: number): number => {
    let low = 0;
    let high = anchors.length - 1;
    if (contentY <= anchors[low].content) return anchors[low].rail;
    if (contentY >= anchors[high].content) return anchors[high].rail;
    while (high - low > 1) {
        const mid = (low + high) >> 1;
        if (anchors[mid].content <= contentY) low = mid;
        else high = mid;
    }
    const from = anchors[low];
    const to = anchors[high];
    const span = to.content - from.content;
    const end = Math.min(from.textEnd ?? to.rail, to.rail);
    return span > 0 ? from.rail + ((contentY - from.content) / span) * (end - from.rail) : from.rail;
};

export const layoutRailSpans = ({ spans, rows, rowGeometry, contentHeight, railHeight, metrics }: LayoutRailSpansInput): RailLayout => {
    if (contentHeight <= 0 || railHeight <= 0) return EMPTY_LAYOUT;
    const packing = spanOffsets(spans, rowGeometry);
    const rendered = spanOffsets(spans, rowGeometry, renderedRows(spans, rows));
    const located: ContentSpan[] = [];
    spans.forEach((span, index) => {
        const estimate = packing[index];
        if (estimate === undefined) return;
        const previous = located.at(-1);
        const contentY = Math.max(previous?.contentY ?? 0, estimate);
        const frameY = Math.min(contentHeight, Math.max(previous?.frameY ?? 0, rendered[index] ?? estimate));
        located.push({ span, contentY, frameY, length: resolveSpanLength(span.contentChars, metrics) });
    });
    const total = (scale: number) => stackSpans(located, contentHeight, scale, metrics.gapMax).total;
    const baseScale = railHeight / contentHeight;
    const maxScale = Math.max(baseScale, 1);
    const target = Math.min(railHeight, total(maxScale)) - FILL_TOLERANCE_PX;
    let scale = baseScale;
    if (total(baseScale) < target) {
        let low = baseScale;
        let high = maxScale;
        for (let step = 0; step < SCALE_SEARCH_STEPS; step += 1) {
            const mid = (low + high) / 2;
            if (total(mid) < target) low = mid;
            else high = mid;
        }
        scale = high;
    }
    const { tops, end } = stackSpans(located, contentHeight, scale, metrics.gapMax);
    const placed = located.map((entry, index) => {
        const top = Math.max(0, Math.min(tops[index], railHeight - metrics.minLength));
        return {
            span: entry.span,
            top,
            length: Math.min(entry.length, railHeight - top),
            overflows: entry.span.contentChars > RAIL_SPAN_CONTENT_CUTOFF,
        };
    });
    shrinkLaneOverlaps(placed, metrics);
    orderSpanEdges(placed, railHeight, metrics);
    const anchors: Anchor[] = [{ content: 0, rail: 0 }];
    placed.forEach(({ span, top, length }, index) => {
        anchors.push({ content: located[index].frameY, rail: top, textEnd: span.kind === 'assistant' ? top + length : undefined });
    });
    anchors.push({ content: contentHeight, rail: Math.max(end, placed.at(-1)?.top ?? 0) });
    return { placed, toRail: interpolate(anchors) };
};

export const findRailSpanAt = (
    placed: readonly PlacedRailSpan[],
    y: number,
    pointerLane: RailLane,
    metrics: RailMetrics,
): number => {
    const from = y - metrics.maxLength - metrics.hitReach;
    let low = 0;
    let high = placed.length;
    while (low < high) {
        const mid = (low + high) >> 1;
        if (placed[mid].top < from) low = mid + 1;
        else high = mid;
    }
    const pointerIndex = LANE_INDEX[pointerLane];
    let best = -1;
    let bestDistance = metrics.hitReach;
    for (let index = low; index < placed.length; index += 1) {
        const { top, length, span } = placed[index];
        if (top > y + metrics.hitReach) break;
        const alongRail = y < top ? top - y : y > top + length ? y - top - length : 0;
        const distance = alongRail + Math.abs(LANE_INDEX[laneOfKind(span.kind)] - pointerIndex) * metrics.lanePenalty;
        if (distance <= bestDistance) {
            best = index;
            bestDistance = distance;
        }
    }
    return best;
};
