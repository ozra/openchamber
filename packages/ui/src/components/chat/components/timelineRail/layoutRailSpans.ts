import { laneOfKind, type RailLane, type RailSpan } from './projectRailSpans';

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

export const resolveRailMetrics = (rootFontPx: number, devicePixelRatio: number, isMobile = false): RailMetrics => {
    const ratio = devicePixelRatio > 0 ? devicePixelRatio : 1;
    const toPx = (rem: number) => Math.max(1, Math.round(rem * rootFontPx * ratio)) / ratio;
    return {
        spanWidth: toPx(isMobile ? 0.15625 : RAIL_SIZES_REM.spanWidth),
        laneGap: toPx(RAIL_SIZES_REM.laneGap),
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
    rowGeometry: (rowKey: string) => RailRowGeometry | undefined;
    contentHeight: number;
    railHeight: number;
    metrics: RailMetrics;
}

interface ContentSpan {
    span: RailSpan;
    contentY: number;
    length: number;
}

interface Anchor {
    content: number;
    rail: number;
}

const EMPTY_LAYOUT: RailLayout = { placed: [], toRail: () => 0 };

const resolveContentSpans = (
    spans: readonly RailSpan[],
    rowGeometry: LayoutRailSpansInput['rowGeometry'],
    metrics: RailMetrics,
): ContentSpan[] => {
    const located: ContentSpan[] = [];
    let floor = 0;
    let index = 0;
    while (index < spans.length) {
        const rowKey = spans[index].rowKey;
        let end = index;
        let rowWeight = 0;
        while (end < spans.length && spans[end].rowKey === rowKey) {
            rowWeight += spans[end].rowWeight;
            end += 1;
        }
        const row = rowGeometry(rowKey);
        if (row && rowWeight > 0) {
            const pxPerWeight = row.size / rowWeight;
            let offset = 0;
            for (let at = index; at < end; at += 1) {
                const span = spans[at];
                floor = Math.max(floor, row.top + offset);
                located.push({ span, contentY: floor, length: resolveSpanLength(span.contentChars, metrics) });
                offset += span.rowWeight * pxPerWeight;
            }
        }
        index = end;
    }
    return located;
};

const stackSpans = (located: readonly ContentSpan[], contentHeight: number, scale: number, gapMax: number) => {
    const tops: number[] = [];
    const anchors: Anchor[] = [{ content: 0, rail: 0 }];
    let previous = anchors[0];
    let paintedEnd = 0;
    const advance = (contentY: number): number => {
        const natural = previous.rail + (contentY - previous.content) * scale;
        return natural - paintedEnd <= gapMax ? natural : paintedEnd + gapMax;
    };
    for (const entry of located) {
        const top = advance(entry.contentY);
        tops.push(top);
        previous = { content: entry.contentY, rail: top };
        anchors.push(previous);
        paintedEnd = Math.max(paintedEnd, top + entry.length);
    }
    const end = advance(contentHeight);
    anchors.push({ content: contentHeight, rail: end });
    return { tops, anchors, total: Math.max(end, paintedEnd) };
};

const shrinkLaneOverlaps = (placed: PlacedRailSpan[], metrics: RailMetrics): void => {
    const lastInLane: Array<PlacedRailSpan | undefined> = [];
    for (const entry of placed) {
        const lane = LANE_INDEX[laneOfKind(entry.span.kind)];
        const previous = lastInLane[lane];
        if (previous) {
            const room = entry.top - previous.top;
            if (previous.length > room) {
                const floor = Math.max(previous.length * (1 - OVERLAP_SHRINK_MAX), metrics.spanWidth);
                previous.length = Math.min(previous.length, Math.max(room, floor));
            }
        }
        lastInLane[lane] = entry;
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
    return span > 0 ? from.rail + ((contentY - from.content) / span) * (to.rail - from.rail) : from.rail;
};

export const layoutRailSpans = ({ spans, rowGeometry, contentHeight, railHeight, metrics }: LayoutRailSpansInput): RailLayout => {
    if (contentHeight <= 0 || railHeight <= 0) return EMPTY_LAYOUT;
    const located = resolveContentSpans(spans, rowGeometry, metrics);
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
    const { tops, anchors } = stackSpans(located, contentHeight, scale, metrics.gapMax);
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
