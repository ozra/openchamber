import { expect, test } from 'bun:test';
import { readSessionNotice, readSessionNoticePart } from '@/lib/opencode/session-notices';
import { projectRailSpans } from '../components/timelineRail/projectRailSpans';
import { attachSyntheticContext } from '../lib/attachSyntheticContext';
import { projectTurnRecords } from '../lib/turns/projectTurnRecords';
import { buildHistoryEntries } from '../lib/turns/timelineEntries';
import type { ChatMessageEntry } from '../lib/turns/types';
import { baselineRows, baselineSchema, createInstructionProjection, instructionBlocks, reconstructionRow, reconstructionSchema } from './instructionHistory';

const t = (key: string) => key;
const base = { sessionID: 'ses_1', time: { created: 4 } };
const user: ChatMessageEntry = {
    info: { ...base, role: 'user', id: 'm1' },
    parts: [{ type: 'text', id: 'p1', messageID: 'm1', sessionID: base.sessionID, text: 'Hello' }],
};
const step: ChatMessageEntry = {
    info: { ...base, id: 'm2', role: 'assistant', agent: 'build', providerID: 'p', modelID: 'm' },
    parts: [],
};

const compaction = (id: string): ChatMessageEntry => ({
    info: { ...base, role: 'compaction', id, status: 'completed', summary: 'Earlier messages', reason: 'auto' }, parts: [],
});

test('only loaded boundaries get blocks, old snapshots stay unknown, and totals exclude the current prompt', () => {
    const data = baselineSchema.parse({
        status: 'ok', orderKnown: true, boundaries: { first: 'm1', compactions: ['a', 'b'], active: 'b' },
        rows: [{ id: 'core/date', label: 'Date', text: '12345' }, { id: 'core/codemode', label: 'Tools', text: '678' }],
    });
    const current = reconstructionRow(base.sessionID, t, { agent: 'build', provider: 'p', model: 'm' }, { source: 'gpt', text: 'not counted' });
    const insert = instructionBlocks(data, base.sessionID, t, current);
    expect(insert([step])).toEqual([step]);
    const partialPage = insert([compaction('b'), step]);
    expect(partialPage.map(item => item.info.id)).toEqual([
        'b', 'reconstruction:ses_1', 'baseline:ses_1:b', 'baseline:ses_1:b:core/date', 'baseline:ses_1:b:core/codemode', 'm2',
    ]);
    expect(readSessionNotice(partialPage[2].info)).toMatchObject({ tokens: 3 });
    expect(readSessionNotice(partialPage[3].info)).toMatchObject({ classKey: 'instructions.environment', tokens: 2 });
    const complete = insert([user, compaction('a'), compaction('b'), step]);
    expect(complete.slice(0, 4).map(item => item.info.id)).toEqual(['missing:ses_1:start', 'm1', 'a', 'missing:ses_1:a']);
    expect(readSessionNotice(complete[0].info)).toMatchObject({ tokens: undefined });
    expect(complete.filter(item => item === current)).toHaveLength(1);
    expect(projectTurnRecords(complete).turns.at(-1)?.waitingNotices).toEqual(partialPage.slice(1, -1));
});

test('unknown boundaries never present the latest snapshot as the beginning of a page', () => {
    const data = baselineSchema.parse({ status: 'ok', orderKnown: true, rows: [{ id: 'a', label: 'Date', text: 'wrong epoch' }] });
    const insert = instructionBlocks(data, base.sessionID, t, reconstructionRow(base.sessionID, t, undefined, { source: 'unavailable' }));
    expect(JSON.stringify(insert([step]))).not.toContain('wrong epoch');
    const older = insert([compaction('previous'), step]);
    expect(older.at(-2)?.info.id).toBe('missing:ses_1:previous');
    expect(JSON.stringify(older)).not.toContain('wrong epoch');
});

test('an initial snapshot stays at session start and protected sources mark its total partial', () => {
    const data = baselineSchema.parse({
        status: 'ok', orderKnown: true, boundaries: { first: 'm1', compactions: [], active: null },
        rows: [{ id: 'file', label: 'One', text: '12345' }, { id: 'secret', label: 'Protected', text: '', protected: true }],
    });
    const current = reconstructionRow(base.sessionID, t, undefined, { source: 'unavailable' });
    const insert = instructionBlocks(data, base.sessionID, t, current);
    expect(insert([step])).toEqual([step]);
    const result = insert([user, step]);
    expect(readSessionNotice(result[1].info)).toMatchObject({
        tokens: 2, label: 'chat.instructions.initial · chat.instructions.partialTotal',
    });
    expect(result.at(-2)).toBe(user);
});

test('the reconstruction identifies the current selection and counts only the prompt', () => {
    const selection = { agent: 'review', provider: 'p', model: 'm' };
    const entry = reconstructionRow(base.sessionID, t, selection, { source: 'agent', text: '12345' });
    expect(readSessionNotice(entry.info)).toMatchObject({
        label: 'chat.instructions.reconstruction · p/m · review · chat.instructions.agentOverride',
        text: 'chat.instructions.currentSelection\n\n12345', tokens: 2,
    });
    const hidden = reconstructionSchema.parse({ source: 'protected', text: 'private' });
    const notice = readSessionNotice(reconstructionRow(base.sessionID, t, selection, hidden).info);
    expect(notice).toMatchObject({ tokens: undefined });
    expect(JSON.stringify(notice)).not.toContain('private');
});
const files: ChatMessageEntry = {
    info: {
        ...base, role: 'synthetic', id: 'm3', description: 'Loaded AGENTS.md',
        text: 'Instructions from: /a/AGENTS.md\none\n\nInstructions from: /AGENTS.md\ntwo',
        metadata: { instruction: { paths: ['/a/AGENTS.md', '/AGENTS.md'] } },
    },
    parts: [],
};

test('baseline and nested files get stable system spans in order without changing stored messages', () => {
    const project = createInstructionProjection(t);
    const baseline = baselineRows({
        status: 'ok', orderKnown: true,
        rows: [{ id: 'file', path: '/old', label: 'old', text: '12345' }],
    }, base.sessionID, t);
    expect(readSessionNotice(baseline[1].info)).toMatchObject({ kind: 'instruction', tokens: 2, path: '/old' });
    const records = project(files)!;
    expect(records).toBe(project(files));
    expect(readSessionNotice(files.info)).toBeUndefined();
    expect(attachSyntheticContext([files])).toEqual([]);
    const messages = [...baseline, ...attachSyntheticContext([user, step, ...records])];
    const projection = projectTurnRecords(messages);
    const entries = buildHistoryEntries({
        staticTurns: projection.turns, lastTurnId: projection.lastTurnId, turnsWithLaterAssistant: new Set(),
        messages, ungroupedMessageIds: projection.ungroupedMessageIds, hasStreamingTurn: true,
        trailingEntryFirstMessage: undefined,
    }, []);
    const spans = projectRailSpans(entries, false);
    expect(spans.map(span => span.kind)).toEqual(['system', 'system', 'user', 'system', 'system']);
    expect(spans.slice(-2).map(span => span.preview)).toEqual(['/a/AGENTS.md', '/AGENTS.md']);
    expect(new Set(spans.map(span => span.spanId)).size).toBe(spans.length);
    const parts = messages.at(-1)!.parts;
    expect(parts.map(part => part.type === 'tool' && readSessionNoticePart(part)?.text)).toEqual(['one', 'two']);
});

test('a change is displayed as the recorded diff and a skill keeps its recorded text', () => {
    const project = createInstructionProjection(t);
    const text = "The instructions from /a/AGENTS.md changed. Here's the diff:\n```diff\n-a\n+b\n```";
    const diff = project({ info: { ...base, role: 'system', id: 'm4', text }, parts: [] })!;
    expect(readSessionNotice(diff[0].info)).toMatchObject({ label: 'chat.instructions.diff · /a/AGENTS.md', text });
    const skill = project({ info: { ...base, role: 'skill', id: 'm5', name: 'review', skill: 'review', text: 'Review.' }, parts: [] })!;
    expect(readSessionNotice(skill[0].info)).toMatchObject({ label: 'chat.instructions.skill · review', text: 'Review.' });
});

test('invalid or ambiguous data never invents text or source boundaries', () => {
    expect(baselineSchema.safeParse({ status: 'ok', orderKnown: true, rows: [{}] }).success).toBe(false);
    if (files.info.role !== 'synthetic') throw new Error('test fixture');
    const text = `${files.info.text}\n\nInstructions from: /AGENTS.md\nthree`;
    const records = createInstructionProjection(t)({ ...files, info: { ...files.info, text } })!;
    expect(records).toHaveLength(1);
    expect(readSessionNotice(records[0].info)?.text).toBe(text);
});

test('a protected nested instruction cannot appear in row text, counts or previews', () => {
    if (files.info.role !== 'synthetic') throw new Error('test fixture');
    const text = files.info.text.replace('one', 'password=example-only');
    const rows = createInstructionProjection(t)({ ...files, info: { ...files.info, text } })!;
    expect(readSessionNotice(rows[0].info)).toMatchObject({ label: 'chat.instructions.protected', tokens: undefined });
    expect(JSON.stringify(rows)).not.toContain('example-only');
    expect(readSessionNotice(rows[1].info)?.text).toBe('two');
});
