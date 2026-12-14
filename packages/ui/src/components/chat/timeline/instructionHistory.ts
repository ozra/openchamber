import { z } from 'zod';
import type { I18nContextValue } from '@/lib/i18n/react-context';
import { registerInstructionNotice } from '@/lib/opencode/session-notices';
import type { ChatMessageEntry } from '../lib/turns/types';

type Translate = I18nContextValue['t'];
export const baselineSchema = z.object({
    boundaries: z.object({ first: z.string().min(1), compactions: z.array(z.string().min(1)), active: z.string().nullable() })
        .refine(({ compactions, active }) => (compactions.at(-1) ?? null) === active && new Set(compactions).size === compactions.length).optional(),
    status: z.enum(['ok', 'partial', 'unsupported', 'unavailable', 'missing']),
    orderKnown: z.boolean(),
    rows: z.array(z.object({
        id: z.string().min(1), label: z.string().min(1), text: z.string(), path: z.string().optional(), protected: z.literal(true).optional(),
    })),
}).refine(({ rows }) => new Set(rows.map(row => row.id)).size === rows.length);
export type InstructionBaseline = z.infer<typeof baselineSchema>;
export const reconstructionSchema = z.union([
    z.object({
        source: z.enum(['agent', 'gpt', 'gpt-6.2', 'gpt-astra', 'meta', 'trinity', 'kimi', 'anthropic']),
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

type RowOptions = { path?: string; classKey?: string; tokens?: number | null };

function row(sessionID: string, id: string, created: number, label: string, text: string, options: RowOptions = {}): ChatMessageEntry {
    const info = { id, sessionID, role: 'synthetic' as const, time: { created }, text, description: label };
    registerInstructionNotice(info, {
        kind: 'instruction', label, text, path: options.path, classKey: options.classKey ?? 'instructions',
        tokens: options.tokens === null ? undefined : options.tokens ?? estimate(text),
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
        return row(sessionID, id, 0, t('chat.instructions.reconstruction'), t('chat.instructions.selectionMissing'), { tokens: null, classKey: 'instructions.system' });
    }
    const label = `${t('chat.instructions.reconstruction')} · ${selection.provider}/${selection.model} · ${selection.agent}`;
    const note = t('chat.instructions.currentSelection');
    if (!('text' in result) || sensitive.test(result.text)) {
        const reason = 'text' in result ? 'protected' : result.source;
        const detail = t(`chat.instructions.reconstruction.${reason}`);
        return row(sessionID, id, 0, `${label} · ${detail}`, `${detail}\n\n${note}`, { tokens: null, classKey: 'instructions.system' });
    }
    const override = result.source === 'agent';
    const source = override ? t('chat.instructions.agentOverride') : `OpenCode 2.4.2 · ${result.source}`;
    const guidance = override ? '' : ` ${t('chat.instructions.toolEstimate')}`;
    const text = `${note}${guidance}\n\n${result.text}`;
    return row(sessionID, id, 0, `${label} · ${source}`, text, {
        path: override ? result.path : undefined, tokens: estimate(result.text),
        classKey: override ? 'instructions.system.agent' : 'instructions.system.provider',
    });
}

export function baselineRows(data: InstructionBaseline, sessionID: string, t: Translate) {
    const active = data.boundaries?.active;
    const prefix = active ? `baseline:${sessionID}:${active}` : `baseline:${sessionID}`;
    const heading = t(active ? 'chat.instructions.compacted' : 'chat.instructions.initial');
    const available = data.rows.filter(item => !item.protected && item.text.length);
    const total = available.length ? available.reduce((sum, item) => sum + estimate(item.text), 0) : undefined;
    const partial = data.status !== 'ok' || available.length !== data.rows.length;
    const label = total === undefined
        ? `${heading} · ${t('chat.instructions.noSnapshot')}`
        : partial ? `${heading} · ${t('chat.instructions.partialTotal')}` : heading;
    const note = [t('chat.instructions.totalDetail')];
    if (data.status !== 'ok') note.unshift(t(`chat.instructions.${data.status}`));
    if (!data.orderKnown && data.rows.length) note.push(t('chat.instructions.order'));
    return [
        row(sessionID, prefix, 0, label, note.join(' '), { tokens: total ?? null }),
        ...data.rows.map(item => {
            const key = sourceClass(item.id.replace(/\/\d+$/, ''));
            return item.protected
                ? row(sessionID, `${prefix}:${item.id}`, 0, t('chat.instructions.protected'), t('chat.instructions.hidden'), { tokens: null, classKey: key })
                : row(sessionID, `${prefix}:${item.id}`, 0, item.label, item.text, { path: item.path, classKey: key });
        }),
    ];
}

export function instructionBlocks(data: InstructionBaseline, sessionID: string, t: Translate, current: ChatMessageEntry) {
    const blocks = new Map<string | null, ChatMessageEntry[]>();
    const boundaries = data.boundaries;
    if (boundaries) blocks.set(boundaries.active, [current, ...baselineRows(data, sessionID, t)]);
    const blockFor = (id: string | null) => {
        const existing = blocks.get(id);
        if (existing) return existing;
        const label = t(id ? 'chat.instructions.compacted' : 'chat.instructions.initial');
        const missing = [row(sessionID, `missing:${sessionID}:${id ?? 'start'}`, 0,
            `${label} · ${t('chat.instructions.noSnapshot')}`, t('chat.instructions.noSnapshotDetail'), { tokens: null })];
        blocks.set(id, missing);
        return missing;
    };
    const unplaced = boundaries ? [] : [current, row(sessionID, `unplaced:${sessionID}`, 0,
        t('chat.instructions.unavailable'), t('chat.instructions.unverifiedBoundary'), { tokens: null })];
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

function recordedRows({ info }: ChatMessageEntry, t: Translate): ChatMessageEntry[] | undefined {
    const { sessionID, id, time } = info;
    if (info.role !== 'system' && info.role !== 'skill' && !(info.role === 'synthetic' && info.metadata?.instruction)) return;
    const hidden = (rowId: string) => row(sessionID, rowId, time.created, t('chat.instructions.protected'), t('chat.instructions.hidden'), { tokens: null });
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
        return row(sessionID, rowId, time.created, path, bodies[i], { path, classKey: 'instructions.rules.directory' });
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
