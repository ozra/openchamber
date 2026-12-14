import type { PlacedRailSpan } from './layoutRailSpans';
import { isPromptKind } from './projectRailSpans';

export type ConversationMapKind = 'prompt' | 'reply';

const MAP_SIZES_REM = {
    boxHeight: 1.25,
    boxGap: 0.125,
    dotPitch: 0.3125,
};

export type ConversationMapMetrics = { readonly [Key in keyof typeof MAP_SIZES_REM]: number };

export const resolveConversationMapMetrics = (rootFontPx: number): ConversationMapMetrics => ({
    boxHeight: MAP_SIZES_REM.boxHeight * rootFontPx,
    boxGap: MAP_SIZES_REM.boxGap * rootFontPx,
    dotPitch: MAP_SIZES_REM.dotPitch * rootFontPx,
});

interface ConversationMapBox {
    kind: ConversationMapKind;
    index: number;
    center: number;
}

interface ConversationMapDot {
    kind: ConversationMapKind;
    center: number;
}

interface ConversationMapLayout {
    boxes: ConversationMapBox[];
    dots: ConversationMapDot[];
}

interface MapEntry {
    kind: ConversationMapKind;
    index: number;
    leading: boolean;
}

const collectEntries = (placed: readonly PlacedRailSpan[]): MapEntry[] => {
    const entries: MapEntry[] = [];
    let lastReply: MapEntry | null = null;
    for (let index = 0; index < placed.length; index += 1) {
        const { kind } = placed[index].span;
        if (isPromptKind(kind)) {
            if (lastReply) lastReply.leading = true;
            lastReply = null;
            entries.push({ kind: 'prompt', index, leading: true });
        } else if (kind === 'assistant') {
            lastReply = { kind: 'reply', index, leading: false };
            entries.push(lastReply);
        }
    }
    if (lastReply) lastReply.leading = true;
    return entries;
};

export const layoutConversationMap = (
    placed: readonly PlacedRailSpan[],
    railHeight: number,
    metrics: ConversationMapMetrics,
): ConversationMapLayout => {
    const half = metrics.boxHeight / 2;
    const pitch = metrics.boxHeight + metrics.boxGap;
    const centerOf = (index: number) => placed[index].top + placed[index].length / 2;
    const clampCenter = (center: number) => Math.max(half, Math.min(center, Math.max(half, railHeight - half)));

    const entries = collectEntries(placed);
    const ordered = [
        ...entries.filter((entry) => entry.kind === 'prompt'),
        ...entries.filter((entry) => entry.kind === 'reply' && entry.leading),
        ...entries.filter((entry) => entry.kind === 'reply' && !entry.leading),
    ];
    const taken: number[] = [];
    const boxes: ConversationMapBox[] = [];
    const leftOut: ConversationMapDot[] = [];
    for (const entry of ordered) {
        const center = clampCenter(centerOf(entry.index));
        let low = 0;
        let high = taken.length;
        while (low < high) {
            const mid = (low + high) >> 1;
            if (taken[mid] < center) low = mid + 1;
            else high = mid;
        }
        const collides = (low < taken.length && taken[low] - center < pitch)
            || (low > 0 && center - taken[low - 1] < pitch);
        if (collides) {
            leftOut.push({ kind: entry.kind, center: centerOf(entry.index) });
            continue;
        }
        taken.splice(low, 0, center);
        boxes.push({ kind: entry.kind, index: entry.index, center });
    }
    boxes.sort((a, b) => a.center - b.center);
    leftOut.sort((a, b) => a.center - b.center);

    const dots: ConversationMapDot[] = [];
    const lastDot: Partial<Record<ConversationMapKind, number>> = {};
    for (const dot of leftOut) {
        const previous = lastDot[dot.kind];
        if (previous !== undefined && dot.center - previous < metrics.dotPitch) continue;
        lastDot[dot.kind] = dot.center;
        dots.push(dot);
    }
    return { boxes, dots };
};
