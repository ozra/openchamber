import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { basename } from 'node:path';
import type { SQLOutputValue } from 'node:sqlite';
import { z } from 'zod';
import { renderCatalog, renderMachines, renderReferences, renderServers, renderSkills } from './render.js';

interface InstructionRow {
  id: string;
  label: string;
  text: string;
  path?: string;
  protected?: true;
}

interface Baseline {
  status: 'ok' | 'partial' | 'unsupported' | 'unavailable' | 'missing';
  rows: InstructionRow[];
  orderKnown: boolean;
  boundaries?: { first: string; compactions: string[]; active: string | null };
}

interface ReaderDatabase {
  exec(sql: string): void;
  prepare(sql: string): {
    get(key: string): Record<string, SQLOutputValue> | null | undefined;
    all(...params: string[]): Record<string, SQLOutputValue>[];
    iterate(...params: string[]): Iterable<Record<string, SQLOutputValue>>;
  };
  close(): void;
}

const require = createRequire(import.meta.url);
const empty = (status: Exclude<Baseline['status'], 'ok'>): Baseline => ({ status, rows: [], orderKnown: false });
const json = z.json();
type SourceValue = z.infer<typeof json>;
const agent = z.strictObject({ id: z.string().trim().min(1), active: z.string(), inactive: z.string(), changed: z.string() });
const secretNames = z.array(z.strictObject({
  name: z.string().max(128).regex(/^[A-Z_][A-Z0-9_]*$/), scope: z.enum(['global', 'project']),
}));
const record = (value: SourceValue): value is Record<string, SourceValue> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: SourceValue | SQLOutputValue | undefined): value is string => typeof value === 'string' && value.trim().length > 0;
const sensitive = /-----BEGIN [\w ]*PRIVATE KEY-----|\bbearer\s+[\w.-]{8,}|(?:api[_-]?key|password|access[_-]?token|secret)["']?\s*[:=]\s*["']?[^\s"']{6,}|:\/\/[^/\s:@]+:[^/\s@]+@|\b(?:sk-|ghp_|github_pat_)[\w-]{16,}/i;

export function sensitiveInstruction(body: string) {
  return sensitive.test(body);
}

const sourcesInRenderOrder = [
  'core/codemode', 'core/codemode-agents', 'core/mcp-guidance', 'core/reference-guidance',
  'core/skill-guidance', 'core/machines', 'core/machines/v2', 'core/instructions', 'core/date',
  'core/environment', 'core/temp-dir', 'core/cwd-instructions', 'core/secrets',
  'api/openchamber.checkout', 'api/openchamber.guidance', 'api/openchamber.response-style',
  'core/agent',
];

function canonical(value: SourceValue): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (!record(value)) return JSON.stringify(value);
  return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
}

function render(key: string, value: SourceValue, rows: InstructionRow[]): boolean {
  if (key === 'core/instructions' || key === 'core/cwd-instructions') {
    const files = key === 'core/cwd-instructions' && !Array.isArray(value) ? [value] : value;
    if (!Array.isArray(files)) return false;
    let complete = true;
    for (const [index, file] of files.entries()) {
      const id = `${key}/${index}`;
      if (record(file) && (file.protected === true || (text(file.path) && sensitive.test(file.path))
        || (text(file.content) && sensitive.test(file.content)))) {
        rows.push({ id, label: key, text: '', protected: true });
        continue;
      }
      if (!record(file) || Object.keys(file).length !== 2 || !text(file.path) || /[\r\n\0]/.test(file.path)
        || !z.string().safeParse(file.content).success) {
        complete = false;
        continue;
      }
      rows.push({
        id, label: basename(file.path), path: file.path,
        text: `Instructions from: ${file.path}\n${file.content}`,
      });
    }
    return complete;
  }

  if ((record(value) && value.protected === true) || (key === 'core/secrets' && secretNames.safeParse(value).success)) {
    rows.push({ id: key, label: key, text: '', protected: true });
    return true;
  }
  let body: string | undefined;
  switch (key) {
    case 'core/mcp-guidance':
      body = renderServers(value);
      break;
    case 'core/reference-guidance':
      body = renderReferences(value);
      break;
    case 'core/machines':
    case 'core/machines/v2':
      body = renderMachines(value, key === 'core/machines/v2');
      break;
    case 'core/date':
      if (text(value)) body = `Today's date: ${value}`;
      break;
    case 'core/environment':
      if (text(value)) body = `Here is some useful information about the environment you are running in:\n${value}`;
      break;
    case 'core/temp-dir':
      if (text(value)) body = `Prefer ${value} over generic system temporary directories such as /tmp; it is pre-created and approved for external access.`;
      break;
    case 'core/skill-guidance':
      body = renderSkills(value);
      break;
    case 'core/codemode':
      body = renderCatalog(value);
      break;
    case 'core/codemode-agents':
      if (text(value)) body = value;
      break;
    case 'core/agent':
      body = agent.safeParse(value).data?.active;
      break;
    default:
      if (key.startsWith('api/') && text(value)) body = `<context key="${key.slice(4)}">\n${value}\n</context>`;
  }
  if (!text(body)) return false;
  rows.push(sensitive.test(body)
    ? { id: key, label: key, text: '', protected: true }
    : { id: key, label: key, text: body });
  return true;
}

function decode(db: ReaderDatabase, manifest: SourceValue): Baseline {
  if (!record(manifest)) return empty('unsupported');
  const keys = Object.keys(manifest);
  if (!keys.length) return empty('missing');
  const orderKnown = keys.every((key) => sourcesInRenderOrder.includes(key));
  let complete = orderKnown;
  let damaged = false;
  const rows: InstructionRow[] = [];
  const blob = db.prepare('SELECT value FROM instruction_blob WHERE hash = ?');
  for (const key of sourcesInRenderOrder) {
    if (!Object.hasOwn(manifest, key)) continue;
    const hash = manifest[key];
    if (!text(hash) || !/^[a-f0-9]{64}$/.test(hash)) {
      damaged = true;
      continue;
    }
    const raw = blob.get(hash)?.value;
    try {
      const value = text(raw) ? json.safeParse(JSON.parse(raw)).data : undefined;
      if (value === undefined || createHash('sha256').update(canonical(value)).digest('hex') !== hash) {
        damaged = true;
        continue;
      }
      if (!render(key, value, rows)) complete = false;
    } catch {
      damaged = true;
    }
  }
  if (!rows.length) return empty(damaged ? 'partial' : 'unsupported');
  return { status: complete && !damaged ? 'ok' : 'partial', rows, orderKnown };
}

export function openViewerDatabase(dbPath: string): ReaderDatabase {
  if (process.versions.bun) {
    const { Database }: { Database: new (path: string, options: { readonly: true }) => ReaderDatabase } = require('bun:sqlite');
    return new Database(dbPath, { readonly: true });
  }
  const { DatabaseSync }: typeof import('node:sqlite') = process.getBuiltinModule?.('node:sqlite') ?? require('node:sqlite');
  return new DatabaseSync(dbPath, { readOnly: true });
}

export function sharedSessionState(dbPath: string, session: {
  id: string; projectID: string; location: { directory: string }; time: { created: number; updated: number };
}) {
  const db = openViewerDatabase(dbPath);
  try {
    const row = db.prepare(`SELECT directory, project_id, time_created, time_updated FROM session_v2
      WHERE id = ? AND workspace_id IS NULL`).get(session.id);
    const updated = z.number().safeParse(row?.time_updated).data;
    if (!row || row.directory !== session.location.directory || row.project_id !== session.projectID
      || row.time_created !== session.time.created || updated === undefined) return 'mismatch';
    if (updated > session.time.updated) return 'advanced';
    return updated === session.time.updated ? 'current' : 'mismatch';
  } finally {
    db.close();
  }
}

function supports(db: ReaderDatabase, table: 'instruction_state' | 'instruction_blob', primary: string, column: string) {
  const fields = db.prepare(`PRAGMA table_info(${table})`).all();
  return fields.some((field) => field.name === primary && field.pk === 1 && text(field.type) && field.type.toUpperCase() === 'TEXT')
    && fields.some((field) => field.name === column && text(field.type) && field.type.toUpperCase() === 'TEXT')
    && fields.every((field) => field.pk === 0 || field.pk === 1);
}

function locateBaseline(db: ReaderDatabase, sessionID: string, baseline: Baseline): Baseline {
  try {
    const first = db.prepare(`SELECT id FROM session_message WHERE session_id = ?
      AND type IN ('user','assistant','compaction','shell') ORDER BY seq LIMIT 1`).get(sessionID)?.id;
    if (!text(first)) return baseline;
    const state = db.prepare('SELECT epoch_start FROM instruction_state WHERE session_id = ?').get(sessionID);
    const boundaries = db.prepare(`SELECT id, seq FROM session_message WHERE session_id = ?
      AND type = 'compaction' AND json_extract(data, '$.status') = 'completed' ORDER BY seq`).all(sessionID);
    const compactions = z.array(z.object({ id: z.string().min(1), seq: z.number().int() })).parse(boundaries);
    const latest = compactions.at(-1);
    const epoch = z.number().int().safeParse(state?.epoch_start).data;
    const active = latest ? latest.id : null;
    const verified = !latest || (epoch !== undefined && epoch > latest.seq);
    return {
      ...(verified ? baseline : empty('unavailable')),
      boundaries: { first, compactions: compactions.map(item => item.id), active },
    };
  } catch {
    return baseline;
  }
}

export async function readInstructionBaseline({ sessionID, dbPath }: { sessionID: string; dbPath: string }): Promise<Baseline> {
  if (!text(dbPath) || !text(sessionID)) return empty('unavailable');
  try {
    const db = openViewerDatabase(dbPath);
    try {
      db.exec('PRAGMA busy_timeout = 0; PRAGMA query_only = ON; BEGIN');
      if (!supports(db, 'instruction_state', 'session_id', 'initial_values')
        || !supports(db, 'instruction_blob', 'hash', 'value')) return empty('unsupported');
      const state = db.prepare('SELECT initial_values FROM instruction_state WHERE session_id = ?').get(sessionID);
      if (!state) return locateBaseline(db, sessionID, empty('missing'));
      if (!text(state.initial_values)) return empty('unsupported');
      const manifest = json.safeParse(JSON.parse(state.initial_values));
      return locateBaseline(db, sessionID, manifest.success ? decode(db, manifest.data) : empty('unsupported'));
    } finally {
      db.close();
    }
  } catch (error) {
    return empty(error instanceof SyntaxError ? 'unsupported' : 'unavailable');
  }
}
