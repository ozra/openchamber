import { z } from 'zod';
import type { I18nContextValue } from '@/lib/i18n/react-context';
import { readSessionNotice, registerInstructionNotice } from '@/lib/opencode/session-notices';
import { normalizeToolName } from '@/lib/opencode/tool-name';
import type { ChatMessageEntry } from '../lib/turns/types';

type Translate = I18nContextValue['t'];
export const baselineSchema = z.object({
    boundaries: z.object({ first: z.string().min(1), compactions: z.array(z.string().min(1)), active: z.string().nullable() })
        .refine(({ compactions, active }) => (compactions.at(-1) ?? null) === active && new Set(compactions).size === compactions.length).optional(),
    status: z.enum(['ok', 'partial', 'unsupported', 'unavailable', 'missing']),
    reason: z.enum(['service', 'database', 'session']).optional().catch(undefined),
    orderKnown: z.boolean(),
    rows: z.array(z.object({
        id: z.string().min(1), label: z.string().min(1), text: z.string(), path: z.string().optional(), protected: z.literal(true).optional(),
    })),
}).refine(({ rows }) => new Set(rows.map(row => row.id)).size === rows.length);
export type InstructionBaseline = z.infer<typeof baselineSchema> & { access?: 'signIn' | 'forbidden' };
export const reconstructionSchema = z.union([
    z.object({
        source: z.enum(['agent', 'gpt', 'gpt-6.2', 'gpt-astra', 'gpt-astra-6.3', 'meta', 'meta-ember', 'trinity', 'kimi', 'anthropic']),
        templateVersion: z.string().regex(/^\d+\.\d+\.\d+$/).optional(),
        path: z.string().optional(),
        text: z.string().min(1),
    }),
    z.object({ source: z.enum(['protected', 'missing', 'unsupported', 'unavailable']) }),
]);
export type Reconstruction = z.infer<typeof reconstructionSchema>;
export type PromptSelection = { provider: string; model: string; agent: string };

const pathsSchema = z.object({ instruction: z.object({ paths: z.array(z.string().min(1)).min(1) }) });
const sourcesSchema = z.object({ instructionSources: z.array(z.string()) });
const sensitive = /-----BEGIN [\w ]*PRIVATE KEY-----|\bbearer\s+[\w.-]{8,}|(?:api[_-]?key|password|access[_-]?token|secret)["']?\s*[:=]\s*["']?[^\s"']{6,}|:\/\/[^/\s:@]+:[^/\s@]+@|\b(?:sk-|ghp_|github_pat_)[\w-]{16,}/i;

function sourceClass(source: string) {
    if (source.startsWith('api/')) return 'instructions.plugin';
    switch (source) {
        case 'core/agent': return 'instructions.system.agent';
        case 'core/codemode':
        case 'core/mcp-guidance':
        case 'core/machines': return 'instructions.tools';
        case 'core/reference-guidance':
        case 'core/skill-guidance': return 'instructions.skills';
        case 'core/date':
        case 'core/environment': return 'instructions.environment';
        case 'core/cwd-instructions': return 'instructions.rules.directory';
        case 'core/instructions': return 'instructions.rules';
        default: return 'instructions';
    }
}

const estimate = (text: string) => Math.ceil(text.length / 4);

type RowOptions = { path?: string; classKey?: string; summaryTokens?: number | null; note?: string };

function row(sessionID: string, id: string, created: number, label: string, text: string, options: RowOptions = {}): ChatMessageEntry {
    const info = { id, sessionID, role: 'synthetic' as const, time: { created }, text, description: label };
    const infoOnly = options.summaryTokens !== undefined;
    registerInstructionNotice(info, {
        kind: 'instruction', label, text, path: options.path, classKey: options.classKey ?? 'instructions',
        infoOnly, note: options.note,
        tokens: infoOnly ? options.summaryTokens ?? undefined : text ? estimate(text) : undefined,
    });
    return { info, parts: [] };
}

export function promptSelection(provider: string | null | undefined, model: string | null | undefined, agent: string | null | undefined) {
    if (!provider || !model || !agent || [provider, model, agent].some(value => sensitive.test(value))) return;
    return { provider, model, agent };
}

export function reconstructionRow(sessionID: string, t: Translate, selection: PromptSelection | undefined, result: Reconstruction) {
    const id = `reconstruction:${sessionID}`;
    if (!selection) {
        return row(sessionID, id, 0, t('chat.instructions.reconstruction'), t('chat.instructions.selectionMissing'), { summaryTokens: null, classKey: 'instructions.system' });
    }
    const label = `${t('chat.instructions.reconstruction')} · ${selection.provider}/${selection.model} · ${selection.agent}`;
    const note = t('chat.instructions.currentSelection');
    if (!('text' in result) || sensitive.test(result.text)) {
        const reason = 'text' in result ? 'protected' : result.source;
        const detail = t(`chat.instructions.reconstruction.${reason}`);
        return row(sessionID, id, 0, label, detail, { summaryTokens: null, classKey: 'instructions.system' });
    }
    const override = result.source === 'agent';
    const template = result.templateVersion ? `${result.source}@${result.templateVersion}` : result.source;
    const source = override ? t('chat.instructions.agentOverride') : `OpenCode · ${template}`;
    const guidance = override ? '' : ` ${t('chat.instructions.toolEstimate')}`;
    return row(sessionID, id, 0, `${label} · ${source}`, result.text, {
        path: override ? result.path : undefined, note: `${note}${guidance}`,
        classKey: override ? 'instructions.system.agent' : 'instructions.system.provider',
    });
}

function baselineRows(data: InstructionBaseline, sessionID: string, t: Translate, current: ChatMessageEntry, promptTokens?: number) {
    const active = data.boundaries?.active;
    const prefix = active ? `baseline:${sessionID}:${active}` : `baseline:${sessionID}`;
    const heading = t(active ? 'chat.instructions.compacted' : 'chat.instructions.initial');
    const available = data.rows.filter(item => !item.protected && item.text.length);
    const total = available.reduce((sum, item) => sum + estimate(item.text), promptTokens ?? 0);
    const partial = promptTokens === undefined || data.status !== 'ok' || available.length !== data.rows.length || !available.length;
    const label = !total
        ? `${heading} · ${t('chat.instructions.noSnapshot')}`
        : partial ? `${heading} · ${t('chat.instructions.partialTotal')}` : heading;
    const note: string[] = [];
    if (promptTokens !== undefined) note.push(t('chat.instructions.totalDetail'));
    if (data.status !== 'ok') note.unshift(t(`chat.instructions.${data.status}`));
    if (!data.orderKnown && data.rows.length) note.push(t('chat.instructions.order'));
    return [
        row(sessionID, prefix, 0, label, note.join(' '), { summaryTokens: total || null }),
        current,
        ...data.rows.map(item => {
            const key = sourceClass(item.id.replace(/\/\d+$/, ''));
            return item.protected
                ? row(sessionID, `${prefix}:${item.id}`, 0, t('chat.instructions.protected'), t('chat.instructions.hidden'), { summaryTokens: null, classKey: key })
                : row(sessionID, `${prefix}:${item.id}`, 0, item.label, item.text, { path: item.path, classKey: key });
        }),
    ];
}

function unplacedBaseline(data: InstructionBaseline, sessionID: string, t: Translate, promptTokens?: number) {
    const reason = data.status === 'unavailable' ? data.access ?? data.reason : undefined;
    const label = reason ? t(`chat.instructions.failure.${reason}`)
        : data.status === 'unsupported' || data.status === 'missing' ? t(`chat.instructions.${data.status}`)
        : t('chat.instructions.unavailable');
    const title = promptTokens === undefined ? label : `${label} · ${t('chat.instructions.partialTotal')}`;
    return row(sessionID, `unplaced:${sessionID}`, 0, title, t('chat.instructions.unverifiedBoundary'), { summaryTokens: promptTokens ?? null });
}

export function instructionBlocks(data: InstructionBaseline, sessionID: string, t: Translate, current: ChatMessageEntry) {
    const blocks = new Map<string | null, ChatMessageEntry[]>();
    const boundaries = data.boundaries;
    const prompt = readSessionNotice(current.info);
    const promptTokens = prompt?.kind === 'instruction' ? prompt.tokens : undefined;
    if (boundaries) blocks.set(boundaries.active, baselineRows(data, sessionID, t, current, promptTokens));
    const blockFor = (id: string | null) => {
        const existing = blocks.get(id);
        if (existing) return existing;
        const label = t(id ? 'chat.instructions.compacted' : 'chat.instructions.initial');
        const missing = [row(sessionID, `missing:${sessionID}:${id ?? 'start'}`, 0,
            `${label} · ${t('chat.instructions.noSnapshot')}`, t('chat.instructions.noSnapshotDetail'), { summaryTokens: null })];
        blocks.set(id, missing);
        return missing;
    };
    const unplaced = boundaries ? [] : [unplacedBaseline(data, sessionID, t, promptTokens), current];
    return (display: ChatMessageEntry[]) => {
        const result = [...unplaced];
        if (boundaries && display.some(message => message.info.id === boundaries.first)) {
            result.push(...blockFor(null));
        }
        for (const entry of display) {
            result.push(entry);
            if (entry.info.role !== 'compaction' || entry.info.status !== 'completed') continue;
            result.push(...blockFor(entry.info.id));
        }
        return result;
    };
}

function splitFiles(text: string, paths: string[]) {
    const markers = paths.map(path => `Instructions from: ${path}\n`);
    if (!text.startsWith(markers[0])) return null;
    const bodies: string[] = [];
    let start = markers[0].length;
    for (const header of markers.slice(1)) {
        const marker = `\n\n${header}`;
        const end = text.indexOf(marker, start);
        if (end < 0 || text.indexOf(marker, end + marker.length) !== -1) return null;
        bodies.push(text.slice(start, end));
        start = end + marker.length;
    }
    return [...bodies, text.slice(start)];
}

function recordedRows(message: ChatMessageEntry, t: Translate): ChatMessageEntry[] | undefined {
    const { info } = message;
    const { sessionID, id, time } = info;
    const hidden = (rowId: string) => row(sessionID, rowId, time.created, t('chat.instructions.protected'), t('chat.instructions.hidden'), { summaryTokens: null });
    if (info.role === 'assistant') {
        let rows: ChatMessageEntry[] | undefined;
        for (const part of message.parts) {
            if (part.type !== 'tool' || part.state.status !== 'completed') continue;
            const { input, output, metadata } = part.state;
            const path = input.path ?? input.filePath ?? input.file_path;
            if (typeof path !== 'string' || !/(?:^|[\\/])AGENTS\.md$/i.test(path) || normalizeToolName(part.tool) !== 'read') continue;
            const rowId = `${id}:read:${part.id}`;
            rows ??= [message];
            rows.push(metadata?.protected === true || sensitive.test(path) || sensitive.test(output)
                ? hidden(rowId)
                : row(sessionID, rowId, part.state.time.end, `${t('chat.instructions.read')} · ${path}`, output,
                    { path, classKey: 'instructions.rules.directory' }));
        }
        return rows;
    }
    if (info.role !== 'system' && info.role !== 'skill' && !(info.role === 'synthetic' && info.metadata?.instruction)) return;
    if (info.metadata?.protected === true) return [hidden(id)];
    if (info.role === 'skill') {
        if (sensitive.test(info.text) || sensitive.test(info.name)) return [hidden(id)];
        return [row(sessionID, id, time.created, `${t('chat.instructions.skill')} · ${info.name}`, info.text, { classKey: 'instructions.skills' })];
    }
    if (info.role === 'system') {
        const sources = sourcesSchema.safeParse(info.metadata).data?.instructionSources;
        if (sensitive.test(info.text) || sources?.some(source => sensitive.test(source))) return [hidden(id)];
        const label = t(/^The instructions from .+? no longer apply\./m.test(info.text) ? 'chat.instructions.removed'
            : info.text.includes('```diff') ? 'chat.instructions.diff' : /^Instructions from: /m.test(info.text)
                ? 'chat.instructions.added' : 'chat.instructions.updated');
        const path = /^The instructions from (.+?) (?:changed\.|no longer apply\.)/m.exec(info.text)?.[1]
            ?? /^Instructions from: (.+)$/m.exec(info.text)?.[1];
        const suffix = path ?? sources?.join(', ');
        const key = sources?.length === 1 ? sourceClass(sources[0]) : path ? 'instructions.rules' : 'instructions';
        return [row(sessionID, id, time.created, suffix ? `${label} · ${suffix}` : label, info.text, { path, classKey: key })];
    }
    const paths = pathsSchema.safeParse(info.metadata).data?.instruction.paths;
    if (!paths) return;
    const bodies = splitFiles(info.text, paths);
    if (!bodies) {
        if (sensitive.test(info.text) || paths.some(path => sensitive.test(path))) return [hidden(id)];
        return [row(sessionID, id, time.created, `${t('chat.instructions.files')} · ${paths.join(', ')}`, info.text)];
    }
    return paths.map((path, i) => {
        const rowId = i ? `${id}:file:${i}` : id;
        if (sensitive.test(path) || sensitive.test(bodies[i])) return hidden(rowId);
        return row(sessionID, rowId, time.created, `${t('chat.instructions.added')} · ${path}`, bodies[i], { path, classKey: 'instructions.rules.directory' });
    });
}

export function createInstructionProjection(t: Translate) {
    const cache = new WeakMap<ChatMessageEntry, ChatMessageEntry[]>();
    return (message: ChatMessageEntry) => {
        const hit = cache.get(message);
        if (hit) return hit;
        const rows = recordedRows(message, t);
        if (rows) cache.set(message, rows);
        return rows;
    };
}
