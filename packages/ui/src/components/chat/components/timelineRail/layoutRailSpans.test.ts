import { describe, expect, test } from 'bun:test';

import {
    RAIL_SPAN_CONTENT_CUTOFF,
    failureDot,
    findRailSpanAt,
    layoutRailSpans as layoutWith,
    resolveRailMetrics,
    resolveSpanLength,
    type PlacedRailSpan,
    type RailMetrics,
    type RailRowGeometry,
} from './layoutRailSpans';

// Round px values, so the expectations below read as plain arithmetic.
const metrics: RailMetrics = {
    spanWidth: 4,
    laneGap: 1,
    minLength: 3,
    maxLength: 28,
    hitReach: 8,
    lanePenalty: 6,
    gapMax: 7,
    frameMinHeight: 6,
    hairline: 1,
};
const layoutRailSpans = (input: Omit<Parameters<typeof layoutWith>[0], 'metrics' | 'rows'>) => layoutWith({ ...input, rows: [], metrics });
const findAt = (placed: readonly PlacedRailSpan[], y: number, lane: Parameters<typeof findRailSpanAt>[2]) => findRailSpanAt(placed, y, lane, metrics);
import type { RailSpan, RailSpanKind } from './projectRailSpans';

const span = (spanId: string, rowKey: string, contentChars: number, rowWeight = 10, kind: RailSpanKind = 'assistant'): RailSpan => ({
    spanId,
    rowKey,
    turnId: rowKey,
    messageId: spanId,
    kind,
    classKey: kind,
    contentChars,
    rowWeight,
    preview: '',
    opensTurn: false,
});

const rows = (geometry: Record<string, RailRowGeometry>) => (rowKey: string) => geometry[rowKey];

/** One empty span per row, rows `pitch` px apart. */
const evenRows = (count: number, pitch: number) => {
    const spans: RailSpan[] = [];
    const geometry: Record<string, RailRowGeometry> = {};
    for (let index = 0; index < count; index += 1) {
        spans.push(span(`s${index}`, `r${index}`, 0));
        geometry[`r${index}`] = { top: index * pitch, size: pitch };
    }
    return { spans, rowGeometry: rows(geometry) };
};

const placedAt = (top: number, length: number, kind: RailSpanKind = 'assistant'): PlacedRailSpan => ({
    span: span(`s${top}-${kind}`, 'r', 1, 10, kind),
    top,
    length,
    overflows: false,
});

describe('resolveRailMetrics', () => {
    test('follows the root font size', () => {
        const normal = resolveRailMetrics(16, 2);
        const larger = resolveRailMetrics(20, 2);
        expect(larger.spanWidth).toBeGreaterThan(normal.spanWidth);
        expect(larger.maxLength).toBeGreaterThan(normal.maxLength);
    });

    test('snaps every size to whole device pixels, at least one', () => {
        for (const ratio of [1, 1.5, 2]) {
            const sizes = resolveRailMetrics(16, ratio);
            for (const value of Object.values(sizes)) {
                expect(Number.isInteger(Math.round(value * ratio * 1000) / 1000)).toBe(true);
                expect(value * ratio).toBeGreaterThanOrEqual(1);
            }
        }
    });
});

describe('resolveSpanLength', () => {
    test('empty content paints the minimum length', () => {
        expect(resolveSpanLength(0, metrics)).toBe(metrics.minLength);
    });

    test('grows continuously on a log scale and clamps at the cutoff', () => {
        const ten = resolveSpanLength(10, metrics);
        const hundred = resolveSpanLength(100, metrics);
        const thousand = resolveSpanLength(1000, metrics);
        expect(ten).toBeGreaterThan(metrics.minLength);
        expect(hundred).toBeGreaterThan(ten);
        expect(thousand).toBeGreaterThan(hundred);
        // Equal steps on the log scale, not on the character count.
        expect(thousand - hundred).toBeLessThan(hundred - ten + 1);
        expect(Math.round(resolveSpanLength(RAIL_SPAN_CONTENT_CUTOFF, metrics) * 1000)).toBe(metrics.maxLength * 1000);
        expect(resolveSpanLength(RAIL_SPAN_CONTENT_CUTOFF * 5, metrics)).toBe(resolveSpanLength(RAIL_SPAN_CONTENT_CUTOFF, metrics));
    });
});

describe('layoutRailSpans', () => {
    test('dense spans keep the minimap scale', () => {
        // Rail spacing 10 px for a 3 px span leaves 7 px of air: nothing to cut.
        const { placed } = layoutRailSpans({ ...evenRows(10, 100), contentHeight: 1000, railHeight: 100 });
        expect(placed.map((entry) => Math.round(entry.top))).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
    });

    test('spreads a row between its spans by their weight', () => {
        const { placed } = layoutRailSpans({
            spans: [span('a', 'r1', 0, 10), span('b', 'r1', 0, 10), span('c', 'r1', 0, 30)],
            rowGeometry: rows({ r1: { top: 0, size: 25 } }),
            contentHeight: 25,
            railHeight: 25,
        });
        expect(placed.map((entry) => entry.top)).toEqual([0, 5, 10]);
    });

    test('cuts a long empty stretch short and lets the rest grow', () => {
        const layout = layoutRailSpans({
            spans: [span('a', 'r1', 0), span('b', 'r2', 0), span('c', 'r3', 0)],
            rowGeometry: rows({ r1: { top: 0, size: 100 }, r2: { top: 100, size: 9000 }, r3: { top: 9100, size: 100 } }),
            contentHeight: 10_000,
            railHeight: 100,
        });
        const [a, b, c] = layout.placed;
        // Uncut, b would sit 1 px below a; the cut stretch after b lets the
        // scale grow, so a and b move apart.
        expect(b.top - a.top).toBeGreaterThan(1);
        expect(Math.abs(c.top - (b.top + b.length) - metrics.gapMax)).toBeLessThan(0.001);
        expect(layout.toRail(10_000)).toBeLessThanOrEqual(100);
    });

    test('the frame maps through the same anchors as the spans', () => {
        const layout = layoutRailSpans({
            spans: [span('a', 'r1', 0), span('b', 'r2', 500)],
            rowGeometry: rows({ r1: { top: 0, size: 3000 }, r2: { top: 3000, size: 200 } }),
            contentHeight: 4000,
            railHeight: 200,
        });
        expect(layout.toRail(0)).toBe(layout.placed[0].top);
        expect(layout.toRail(3000)).toBe(layout.placed[1].top);
        // Monotone between anchors.
        expect(layout.toRail(1500)).toBeGreaterThanOrEqual(layout.toRail(1000));
        expect(layout.toRail(3500)).toBeGreaterThanOrEqual(layout.toRail(3000));
    });

    test('marks content past the cutoff', () => {
        const { placed } = layoutRailSpans({
            spans: [span('a', 'r1', RAIL_SPAN_CONTENT_CUTOFF), span('b', 'r1', RAIL_SPAN_CONTENT_CUTOFF + 1)],
            rowGeometry: rows({ r1: { top: 0, size: 100 } }),
            contentHeight: 100,
            railHeight: 100,
        });
        expect(placed.map((entry) => entry.overflows)).toEqual([false, true]);
    });

    test('a short prompt after a longer reply ends later and keeps its click target and frame anchor', () => {
        const layout = layoutRailSpans({
            spans: [span('ready', 'a', 200), span('go', 'b', 2, 10, 'user'), span('work', 'c', 500, 10, 'tool')],
            rowGeometry: rows({ a: { top: 0, size: 8 }, b: { top: 8, size: 22 }, c: { top: 30, size: 70 } }),
            contentHeight: 100, railHeight: 100,
        });
        const [reply, prompt] = layout.placed;
        expect(prompt.top + prompt.length).toBeGreaterThan(reply.top + reply.length);
        expect(prompt.length).toBeCloseTo(resolveSpanLength(2, metrics));
        expect(layout.toRail(8)).toBeCloseTo(prompt.top);
        expect(findAt(layout.placed, prompt.top + prompt.length / 2, 'start')).toBe(1);
        expect(findAt(layout.placed, reply.top + reply.length / 2, 'center')).toBe(0);
    });

    test('keeps both edges ordered across lanes even with more spans than pixels', () => {
        const kinds: RailSpanKind[] = ['user', 'assistant', 'tool', 'reasoning', 'response', 'system', 'delegated'];
        const input = evenRows(180, 10);
        input.spans.forEach((entry, i) => {
            entry.kind = kinds[i % kinds.length];
            entry.contentChars = i % 2 ? 2 : 10_000;
        });
        const { placed } = layoutRailSpans({ ...input, contentHeight: 1800, railHeight: 100 });
        for (let index = 0; index < placed.length; index += 1) {
            const entry = placed[index];
            expect(entry.top + entry.length).toBeLessThanOrEqual(100);
            expect(entry.length).toBeGreaterThanOrEqual(metrics.minLength);
            expect(entry.length).toBeLessThanOrEqual(metrics.maxLength);
            if (index > 0) {
                const previous = placed[index - 1];
                expect(entry.top).toBeGreaterThan(previous.top);
                expect(entry.top + entry.length).toBeGreaterThan(previous.top + previous.length);
            }
        }
    });

    test('overlapping short mobile markers retain the minimum length even on thinner lanes', () => {
        const mobile = resolveRailMetrics(16, 1, true);
        const { placed } = layoutWith({
            ...evenRows(30, 10), rows: [], contentHeight: 300, railHeight: 60, metrics: mobile,
        });
        expect(placed.every(entry => entry.length >= mobile.minLength)).toBe(true);
    });

    test('a dense tool tail leaves the earlier replies in place', () => {
        const tops = [
            ...Array.from({ length: 30 }, (_, i) => 18 * i),
            ...Array.from({ length: 150 }, (_, i) => 540 + i * 0.4),
        ];
        const { placed } = layoutWith({
            spans: tops.map((_, i) => span(String(i), String(i), i < 30 ? 1000 : 0, 1, i < 30 ? 'assistant' : 'tool')),
            metrics: resolveRailMetrics(16, 1), rows: [],
            rowGeometry: key => ({ top: tops[Number(key)] * 100, size: 10 }),
            contentHeight: 60000, railHeight: 600,
        });
        for (let i = 0; i < 30; i++) {
            expect(placed[i].top).toBeCloseTo(tops[i]);
            expect(placed[i].length).toBeGreaterThanOrEqual(18);
        }
    });

    for (const { tops, promptSize } of [
        { tops: [0, 8, 18, 23, 35, 47, 59, 71, 83, 95], promptSize: 0 },
        { tops: [0, 8, 18, 23, 26, 54, 66, 78, 90], promptSize: 10000 },
    ]) {
        test(`short tools between a long reply and a ${promptSize} character prompt own their centers`, () => {
            const kinds: RailSpanKind[] = ['assistant', 'tool', 'tool', 'tool'];
            const sizes = resolveRailMetrics(16, 1);
            const { placed } = layoutWith({
                spans: tops.map((_, i) => span(String(i), String(i), i === 0 ? 10000 : i === 4 ? promptSize : 0, 1, kinds[i] ?? 'user')),
                metrics: sizes, rows: [],
                rowGeometry: key => ({ top: tops[Number(key)] * 10, size: 10 }),
                contentHeight: 1000, railHeight: 100,
            });
            for (const i of [1, 2, 3]) {
                const { top, length } = placed[i];
                expect(findRailSpanAt(placed, top + length / 2, 'end', sizes)).toBe(i);
            }
        });
    }

    test('keeps positions in order when the list reports a stale row above the one before it', () => {
        const { placed } = layoutRailSpans({
            spans: [span('a', 'r1', 0), span('b', 'r2', 0), span('c', 'r3', 0)],
            rowGeometry: rows({ r1: { top: 0, size: 100 }, r2: { top: 500, size: 100 }, r3: { top: 200, size: 100 } }),
            contentHeight: 1000,
            railHeight: 100,
        });
        for (let index = 1; index < placed.length; index += 1) {
            expect(placed[index].top).toBeGreaterThanOrEqual(placed[index - 1].top);
        }
    });

    test('a span running into the next one in its lane shrinks by at most 30% and never below its width', () => {
        const { placed } = layoutRailSpans({
            spans: [span('a', 'r1', 1000), span('t', 'r1', 100, 10, 'tool'), span('b', 'r2', 1000), span('c', 'r3', 1000)],
            rowGeometry: rows({ r1: { top: 0, size: 4 }, r2: { top: 4, size: 18 }, r3: { top: 22, size: 78 } }),
            contentHeight: 100,
            railHeight: 100,
        });
        const full = resolveSpanLength(1000, metrics);
        const [a, t, b, c] = placed;
        expect([a.top, t.top, b.top, c.top]).toEqual([0, 2, 4, 22]);
        // 4 px of room: the 30% limit stops it short of b.
        expect(Math.abs(a.length - (full * 0.7))).toBeLessThan(0.00001);
        // 18 px of room is within the limit: it ends where c starts.
        expect(Math.abs(b.length - (18))).toBeLessThan(0.00001);
        expect(Math.abs(c.length - (full))).toBeLessThan(0.00001);
        // The tool call in its own lane takes nothing away.
        expect(t.length).toBe(resolveSpanLength(100, metrics));
    });

    test('leaves out rows the list has not positioned', () => {
        const { placed } = layoutRailSpans({
            spans: [span('a', 'r1', 0), span('b', 'missing', 0)],
            rowGeometry: rows({ r1: { top: 0, size: 100 } }),
            contentHeight: 100,
            railHeight: 100,
        });
        expect(placed.map((entry) => entry.span.spanId)).toEqual(['a']);
    });
});

describe('findRailSpanAt', () => {
    test('a point on a span selects it', () => {
        expect(findAt([placedAt(10, 5), placedAt(40, 5)], 12, 'center')).toBe(0);
    });

    test('the gap between two spans splits at the midpoint', () => {
        const placed = [placedAt(10, 4), placedAt(24, 4)];
        // Gap from 14 to 24; the midpoint is 19.
        expect(findAt(placed, 18, 'center')).toBe(0);
        expect(findAt(placed, 20, 'center')).toBe(1);
    });

    test('the lane under the pointer picks between spans level with each other', () => {
        const placed = [placedAt(10, 10, 'user'), placedAt(10, 10, 'tool')];
        expect(findAt(placed, 15, 'start')).toBe(0);
        expect(findAt(placed, 15, 'end')).toBe(1);
    });

    test('mobile lanes fit the chosen width while desktop follows interface size', () => {
        for (const width of [10, 14, 23, 36]) {
            for (const ratio of [1, 2.625, 3]) {
                const mobile = resolveRailMetrics(16, ratio, true, width);
                expect(mobile.spanWidth * 3 + mobile.laneGap * 4).toBeCloseTo(width);
                expect(resolveRailMetrics(16, ratio, false, width)).toEqual(resolveRailMetrics(16, ratio));
            }
        }
    });

    test('a mobile failure dot stays on its tool lane inside the flush frame', () => {
        for (const ratio of [1, 2, 3]) {
            const mobile = resolveRailMetrics(16, ratio, true);
            const { size, offset } = failureDot(mobile, true);
            expect(offset + size / 2).toBeCloseTo(mobile.spanWidth / 2);
            expect(offset + size).toBeLessThanOrEqual(mobile.spanWidth + mobile.laneGap);
        }
    });

    test('a span in another lane is still reached when nothing is closer', () => {
        expect(findAt([placedAt(10, 10, 'tool')], 15, 'start')).toBe(-1);
        expect(findAt([placedAt(10, 10, 'assistant')], 15, 'start')).toBe(0);
    });

    test('overlapping spans in one lane resolve to the later one, which paints on top', () => {
        expect(findAt([placedAt(10, 10), placedAt(14, 10)], 16, 'center')).toBe(1);
    });

    test('a short span is reachable within the hit reach', () => {
        expect(findAt([placedAt(50, metrics.minLength)], 50 - metrics.hitReach + 1, 'center')).toBe(0);
    });

    test('nothing is selected out of reach', () => {
        expect(findAt([placedAt(50, 3)], 50 - metrics.hitReach - 2, 'center')).toBe(-1);
        expect(findAt([], 10, 'center')).toBe(-1);
    });

    test('finds spans after long ones far above', () => {
        const placed = [placedAt(0, metrics.maxLength), ...Array.from({ length: 50 }, (_, index) => placedAt(40 + index * 10, 3))];
        expect(findAt(placed, 341, 'center')).toBe(31);
    });
});
