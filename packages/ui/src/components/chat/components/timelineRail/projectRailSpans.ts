import { z } from 'zod';

import { toolClass } from '@/lib/conversationColors';
import { readShellCancellation, readShellCompletion } from '@/lib/opencode/background-shell';
import { noticeClass } from '@/lib/opencode/conversationClass';
import { readDispatchedSessionResult } from '@/lib/opencode/dispatched-session';
import type { Message, Part, ToolInput, ToolPart } from '@/lib/opencode/model';
import { readPromptOrigin } from '@/lib/opencode/prompt-origin';
import { isQuestionTool, normalizeToolName, renderedPage } from '@/lib/opencode/tools';
import { readSessionNotice, readSessionNoticePart, type SessionNotice } from '@/lib/opencode/session-notices';
import { isSubagentCancellationNote, readSubagentRun } from '@/lib/opencode/subagent-run';
import { readShareAnswer } from '@/lib/share-pages/answer';
import { readSourceControlProvider } from '@/lib/source-control/providers/registry';
import { readWorkflowReport } from '@/lib/workflows/report';

import { isHiddenUserMessage } from '../../message/hiddenUserMessage';
import { normalizeUserDisplayParts } from '../../message/normalizeUserDisplayParts';
import { filterVisibleParts, isEmptyTextPart, normalizeParts } from '../../message/partUtils';
import { questionAnswersForCall } from '../../message/parts/toolRow/questionOutput';
import type { TimelineEntry } from '../../lib/turns/timelineEntries';
import type { ChatMessageEntry } from '../../lib/turns/types';

export type RailSpanKind = 'user' | 'delegated' | 'response' | 'assistant' | 'reasoning' | 'tool' | 'system';

export const isPromptKind = (kind: RailSpanKind): boolean => kind === 'user' || kind === 'delegated';

export type RailLane = 'start' | 'center' | 'end';

export interface RailSpan {
    spanId: string;
    rowKey: string;
    turnId: string | null;
    messageId: string;
    partId?: string;
    kind: RailSpanKind;
    classKey: string;
    toolName?: string;
    toolFailed?: boolean;
    contentChars: number;
    rowWeight: number;
    preview: string;
    opensTurn: boolean;
}

const PREVIEW_MAX_CHARS = 200;

const TEXT_CHARS_PER_LINE = 90;
const TEXT_LINE_PX = 22;
const TEXT_BLOCK_PX = 24;
const TOOL_ROW_PX = 32;
const REASONING_ROW_PX = 44;
const NOTICE_ROW_PX = 32;

export const laneOfKind = (kind: RailSpanKind): RailLane => {
    if (kind === 'user' || kind === 'response') return 'start';
    if (kind === 'tool') return 'end';
    return 'center';
};

const textWeight = (chars: number): number => TEXT_BLOCK_PX + TEXT_LINE_PX * Math.ceil(chars / TEXT_CHARS_PER_LINE);

const toPreview = (text: string): string => {
    const collapsed = text.replace(/\s+/g, ' ').trim();
    return collapsed.length > PREVIEW_MAX_CHARS ? `${collapsed.slice(0, PREVIEW_MAX_CHARS - 1)}…` : collapsed;
};

const countInputChars = (input: ToolInput): number => {
    let sum = 0;
    for (const value of Object.values(input)) sum += JSON.stringify(value).length;
    return sum;
};

const previewField = z.string().optional().catch(undefined);
const toolPreviewSchema = z.object({
    description: previewField,
    path: previewField,
    filePath: previewField,
    command: previewField,
    pattern: previewField,
    query: previewField,
    url: previewField,
    prompt: previewField,
});

const toolPreview = (input: ToolInput): string => {
    for (const value of Object.values(toolPreviewSchema.parse(input))) {
        if (value?.trim()) return toPreview(value);
    }
    return '';
};

const joinedText = (parts: readonly Part[]): string => parts
    .map((part) => (part.type === 'text' ? part.text : part.type === 'file' ? part.filename ?? '' : ''))
    .filter(Boolean)
    .join('\n');

const recordText = (info: Message): string | null => {
    switch (info.role) {
        case 'synthetic':
        case 'system':
        case 'skill':
            return info.text;
        case 'shell':
            return `${info.command}\n${info.output?.output ?? ''}`;
        case 'compaction':
            return info.summary;
        case 'agent-switched':
            return info.agent;
        case 'model-switched':
            return info.model.id;
        case 'location-switched':
            return info.directory;
        case 'idle':
        case 'user':
        case 'assistant':
            return null;
    }
};

interface RowContext {
    rowKey: string;
    turnId: string | null;
}

const recordClass = (info: Message): string => {
    switch (info.role) {
        case 'compaction': return 'session.compaction';
        case 'shell': return 'tools.execute.shell';
        case 'skill': return 'instructions.skills';
        case 'agent-switched': return 'session.agent';
        case 'model-switched': return 'session.model';
        case 'location-switched': return 'session.location';
        case 'synthetic': {
            if (readShellCompletion(info) || readShellCancellation(info)) return 'tools.execute.shell';
            const run = readSubagentRun(info);
            if (run?.state === 'running') return 'delegation.spawn';
            if (run || readDispatchedSessionResult(info) || isSubagentCancellationNote(info)) return 'delegation.result';
            if (readWorkflowReport(info)) return 'automation.workflow';
            if (readShareAnswer(info)) return 'user.answer';
            break;
        }
    }
    return 'session.system';
};

const recordFields = (classKey: string, text: string, notice?: SessionNotice) => {
    const response = classKey.startsWith('user.');
    return {
        classKey,
        kind: response ? 'response' as const : 'system' as const,
        contentChars: response ? 0 : text.length,
        rowWeight: NOTICE_ROW_PX,
        preview: response ? '' : toPreview(notice?.kind === 'instruction' ? notice.label : text),
    };
};

const hasDirectAnswer = ({ tool, state }: ToolPart): boolean => {
    if (state.status !== 'completed') return false;
    if (isQuestionTool(tool)) {
        const answers = questionAnswersForCall(state.metadata, state.input, state.output, '');
        return answers?.some(({ answer }) => answer.trim().length > 0) ?? false;
    }
    const ask = renderedPage(tool, state)?.ask;
    return ask?.kind === 'answered' || ask?.kind === 'declined';
};

const projectPart = (part: Part, message: ChatMessageEntry, row: RowContext): RailSpan | null => {
    const base = { rowKey: row.rowKey, turnId: row.turnId, messageId: message.info.id, partId: part.id, spanId: part.id, opensTurn: false };
    switch (part.type) {
        case 'text': {
            if (isEmptyTextPart(part)) return null;
            const chars = part.text.length;
            const classKey = message.info.role === 'assistant' && message.info.finish === 'tool-calls' ? 'assistant.commentary' : 'assistant.reply';
            return { ...base, kind: 'assistant', classKey, contentChars: chars, rowWeight: textWeight(chars), preview: toPreview(part.text) };
        }
        case 'reasoning':
            return { ...base, kind: 'reasoning', classKey: 'assistant.reasoning', contentChars: part.text.length, rowWeight: REASONING_ROW_PX, preview: toPreview(part.text) };
        case 'tool': {
            const notice = readSessionNoticePart(part);
            if (notice) return { ...base, ...recordFields(noticeClass(notice), notice.text, notice) };
            const { state } = part;
            const output = state.status === 'completed' ? state.output : state.status === 'error' ? `${state.error}${state.output ?? ''}` : '';
            const classKey = toolClass(part.tool);
            return {
                ...base,
                spanId: `${message.info.id}:${part.id}`,
                kind: classKey.startsWith('delegation.') ? 'system' : 'tool',
                classKey,
                toolName: normalizeToolName(part.tool) || part.tool,
                toolFailed: state.status === 'error',
                contentChars: countInputChars(state.input) + output.length,
                rowWeight: TOOL_ROW_PX,
                preview: toolPreview(state.input),
            };
        }
        case 'file':
        case 'agent':
            return null;
    }
};

const projectMessage = (message: ChatMessageEntry, row: RowContext, includeReasoning: boolean, out: RailSpan[]): void => {
    const { info } = message;
    const base = { rowKey: row.rowKey, turnId: row.turnId, messageId: info.id, spanId: info.id };
    if (info.role === 'user') {
        if (isHiddenUserMessage(message)) return;
        const delegated = readPromptOrigin(info);
        const text = joinedText(normalizeUserDisplayParts(normalizeParts(message.parts), readSourceControlProvider));
        out.push({
            ...base,
            kind: delegated ? 'delegated' : 'user',
            classKey: delegated ? 'delegation.prompt' : 'user.prompt',
            contentChars: text.length,
            rowWeight: textWeight(text.length),
            preview: toPreview(text),
            opensTurn: row.turnId === info.id,
        });
        return;
    }
    if (info.role === 'assistant') {
        for (const part of filterVisibleParts(message.parts, { includeReasoning })) {
            const span = projectPart(part, message, row);
            if (!span) continue;
            out.push(span);
            if (span.kind === 'tool' && part.type === 'tool' && hasDirectAnswer(part)) {
                out.push({ ...base, spanId: `${span.spanId}:answer`, partId: part.id, opensTurn: false, ...recordFields('user.answer', '') });
            }
        }
        return;
    }
    const text = recordText(info);
    if (text === null) return;
    const notice = readSessionNotice(info);
    const fields = recordFields(notice ? noticeClass(notice) : recordClass(info), text, notice);
    out.push({
        ...base,
        ...fields,
        opensTurn: fields.kind !== 'response' && row.turnId === info.id,
    });
};

const projectEntry = (entry: TimelineEntry, includeReasoning: boolean): RailSpan[] => {
    const spans: RailSpan[] = [];
    if (entry.kind === 'ungrouped') {
        projectMessage(entry.message, { rowKey: entry.key, turnId: null }, includeReasoning, spans);
        return spans;
    }
    const row = { rowKey: entry.key, turnId: entry.turn.turnId };
    for (const record of entry.turn.messages) projectMessage(record.message, row, includeReasoning, spans);
    return spans;
};

const spansByEntry = { shown: new WeakMap<TimelineEntry, RailSpan[]>(), hidden: new WeakMap<TimelineEntry, RailSpan[]>() };

export const projectRailSpans = (entries: readonly TimelineEntry[], includeReasoning: boolean): RailSpan[] => {
    const cache = includeReasoning ? spansByEntry.shown : spansByEntry.hidden;
    const spans: RailSpan[] = [];
    for (const entry of entries) {
        let entrySpans = cache.get(entry);
        if (!entrySpans) {
            entrySpans = projectEntry(entry, includeReasoning);
            cache.set(entry, entrySpans);
        }
        for (const span of entrySpans) spans.push(span);
    }
    return spans;
};
