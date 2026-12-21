import { expect, test } from 'bun:test';
import { readSessionNotice, readSessionNoticePart } from '@/lib/opencode/session-notices';
import { projectRailSpans } from '../components/timelineRail/projectRailSpans';
import { attachSyntheticContext } from '../lib/attachSyntheticContext';
import { projectTurnRecords } from '../lib/turns/projectTurnRecords';
import { buildHistoryEntries } from '../lib/turns/timelineEntries';
import type { ChatMessageEntry } from '../lib/turns/types';
import { baselineSchema, createInstructionProjection, instructionBlocks, reconstructionRow, reconstructionSchema } from './instructionHistory';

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

test('only the retained block includes the current prompt in its leading total', () => {
    const data = baselineSchema.parse({
        status: 'ok', orderKnown: true, boundaries: { first: 'm1', compactions: ['a', 'b'], active: 'b' },
        rows: [{ id: 'core/date', label: 'Date', text: '12345' }, { id: 'core/codemode', label: 'Tools', text: '678' }],
    });
    const current = reconstructionRow(base.sessionID, t, { agent: 'build', provider: 'p', model: 'm' }, { source: 'gpt', text: '12345' });
    const insert = instructionBlocks(data, base.sessionID, t, current);
    expect(insert([step])).toEqual([step]);
    const partialPage = insert([compaction('b'), step]);
    expect(partialPage.map(item => item.info.id)).toEqual([
        'b', 'baseline:ses_1:b', 'reconstruction:ses_1', 'baseline:ses_1:b:core/date', 'baseline:ses_1:b:core/codemode', 'm2',
    ]);
    expect(readSessionNotice(partialPage[1].info)).toMatchObject({ tokens: 5, infoOnly: true });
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
    const current = reconstructionRow(base.sessionID, t, { agent: 'build', provider: 'p', model: 'm' }, { source: 'agent', text: '12345' });
    const [header, prompt] = instructionBlocks(data, base.sessionID, t, current)([user]);
    expect(readSessionNotice(header.info)).toMatchObject({
        tokens: 2, infoOnly: true, label: 'chat.instructions.unavailable · chat.instructions.partialTotal',
    });
    expect(prompt).toBe(current);
});

test('unplaced baselines explain known failures without exposing server diagnostics', () => {
    const current = reconstructionRow(base.sessionID, t, undefined, { source: 'unavailable' });
    for (const [status, reason, key] of [
        ['unavailable', 'service', 'failure.service'],
        ['unavailable', 'database', 'failure.database'],
        ['unavailable', 'session', 'failure.session'],
        ['unavailable', 'private diagnostic', 'unavailable'],
        ['missing', undefined, 'missing'],
        ['unsupported', undefined, 'unsupported'],
    ]) {
        const data = baselineSchema.parse({ status, reason, rows: [], orderKnown: false });
        const entries = instructionBlocks(data, base.sessionID, t, current)([user]);
        expect(readSessionNotice(entries[0].info)).toMatchObject({ label: `chat.instructions.${key}`, tokens: undefined });
        expect(JSON.stringify(entries)).not.toContain('private diagnostic');
    }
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
    expect(readSessionNotice(result[0].info)).toMatchObject({
        tokens: 2, label: 'chat.instructions.initial · chat.instructions.partialTotal',
    });
    expect(result.at(-2)).toBe(user);
});

test('the reconstruction identifies the current selection and counts only the prompt', () => {
    const selection = { agent: 'review', provider: 'p', model: 'm' };
    const entry = reconstructionRow(base.sessionID, t, selection, { source: 'agent', text: '12345' });
    expect(readSessionNotice(entry.info)).toMatchObject({
        label: 'chat.instructions.reconstruction · p/m · review · chat.instructions.agentOverride',
        note: 'chat.instructions.currentSelection', text: '12345', tokens: 2,
    });
    const provider = reconstructionSchema.parse({ source: 'gpt-astra-6.3', templateVersion: '2.6.3', text: '12345' });
    expect(readSessionNotice(reconstructionRow(base.sessionID, t, selection, provider).info)).toMatchObject({
        label: 'chat.instructions.reconstruction · p/m · review · OpenCode · gpt-astra-6.3@2.6.3', tokens: 2,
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
    const baseline = instructionBlocks({
        status: 'ok', orderKnown: true, boundaries: { first: 'm1', compactions: [], active: null },
        rows: [{ id: 'file', path: '/old', label: 'old', text: '12345' }],
    }, base.sessionID, t, reconstructionRow(base.sessionID, t, undefined, { source: 'missing' }))([user]);
    expect(readSessionNotice(baseline[2].info)).toMatchObject({ kind: 'instruction', tokens: 2, path: '/old' });
    const records = project(files)!;
    expect(records).toBe(project(files));
    expect(readSessionNotice(files.info)).toBeUndefined();
    expect(attachSyntheticContext([files])).toEqual([]);
    const messages = [...baseline, ...attachSyntheticContext([step, ...records])];
    const projection = projectTurnRecords(messages);
    const entries = buildHistoryEntries({
        staticTurns: projection.turns, lastTurnId: projection.lastTurnId, turnsWithLaterAssistant: new Set(),
        messages, ungroupedMessageIds: projection.ungroupedMessageIds, hasStreamingTurn: true,
        trailingEntryFirstMessage: undefined,
    }, []);
    const spans = projectRailSpans(entries, false);
    expect(spans.map(span => span.kind)).toEqual(['system', 'system', 'system', 'user', 'system', 'system']);
    expect(spans.slice(-2).map(span => span.preview)).toEqual(['chat.instructions.added · /a/AGENTS.md', 'chat.instructions.added · /AGENTS.md']);
    expect(new Set(spans.map(span => span.spanId)).size).toBe(spans.length);
    const parts = messages.at(-1)!.parts;
    expect(parts.map(part => part.type === 'tool' && readSessionNoticePart(part)?.text)).toEqual(['one', 'two']);
});

test('completed AGENTS.md reads keep the tool and add only the recorded output to instruction history', () => {
    const project = createInstructionProjection(t);
    const read = (path: string, output: string) => ({
        type: 'tool' as const, id: path, callID: path, sessionID: base.sessionID, messageID: step.info.id, tool: 'opencode.read',
        state: { status: 'completed' as const, input: { path }, output, time: { start: 4, end: 5 } },
    });
    const doc = read('README.md', 'See AGENTS.md');
    const rules = read('src/AGENTS.md', '2: Only this line');
    const message = { ...step, parts: [doc, rules, read('AGENTS.md.bak', 'old')] };
    const rows = project(message);
    expect(rows).toHaveLength(2);
    expect(rows![0]).toBe(message);
    expect(project({ ...step, parts: [{ ...rules, tool: 'runtime.read:2' }] })).toHaveLength(2);
    const parts = attachSyntheticContext([user, ...rows!]).at(-1)!.parts;
    const last = parts.at(-1);
    expect(last?.type === 'tool' && readSessionNoticePart(last)).toMatchObject({
        classKey: 'instructions.rules.directory', label: 'chat.instructions.read · src/AGENTS.md',
        path: 'src/AGENTS.md', text: rules.state.output,
    });
    expect(project({ ...step, parts: [{ ...rules, state: { ...rules.state, status: 'error', error: 'failed' } }, doc] })).toBeUndefined();
    const secret = read('C:\\repo\\AGENTS.md', 'password=private');
    const hidden = project({ ...step, parts: [secret] })![1];
    expect(readSessionNotice(hidden.info)).toMatchObject({ label: 'chat.instructions.protected', tokens: undefined });
    expect(JSON.stringify(hidden)).not.toContain('private');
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
