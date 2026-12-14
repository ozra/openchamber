import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { isRecord, isString } from '../shared/object-guards.js';
import { openViewerDatabase, readInstructionBaseline } from '../instruction-viewer/reader.js';

const transcript = z.json();
function mentions(value: z.infer<typeof transcript>, names: string[], depth = 0): boolean {
  if (depth > 12) return false;
  if (isString(value)) {
    return names.some(name => {
      if (value === name) return true;
      for (let pos = value.indexOf(name); pos >= 0; pos = value.indexOf(name, pos + 1)) {
        if ((pos === 0 || /[\s([`'"<]/.test(value[pos - 1] ?? ''))
          && /^(?:$|[\s)\]`'">,]|:\d+|#L\d+)/.test(value.slice(pos + name.length, pos + name.length + 4))) return true;
      }
      return false;
    });
  }
  if (!Array.isArray(value) && !isRecord(value)) return false;
  return Object.entries(value).some(([field, item]) =>
    !['native', 'reasoning', 'encrypted', 'signature'].includes(field) && mentions(item, names, depth + 1));
}

export async function referenced(dbPath: string, sessionID: string, directory: string, requested: string) {
  const absolute = path.resolve(directory, requested);
  const baseline = await readInstructionBaseline({ dbPath, sessionID });
  if (baseline.rows.some(row => row.path && path.resolve(directory, row.path) === absolute)) return true;
  const names = new Set([absolute, requested, pathToFileURL(absolute).href]);
  const relative = path.relative(directory, absolute);
  if (relative && !relative.startsWith('..')) {
    names.add(relative);
    names.add(`./${relative}`);
  }
  for (const name of [...names]) names.add(name.split('/').map(encodeURIComponent).join('/'));
  const candidates = [...names].filter(Boolean);
  const db = openViewerDatabase(dbPath);
  try {
    db.exec('PRAGMA query_only = ON; PRAGMA busy_timeout = 0');
    for (const table of ['session_part', 'session_message']) {
      const filters = candidates.map(() => 'instr(data, ?) > 0').join(' OR ');
      const rows = db.prepare(`SELECT data FROM ${table} WHERE session_id = ? AND type != 'reasoning'
        AND length(data) <= 2097152 AND (${filters})`).iterate(sessionID, ...candidates);
      for (const row of rows) {
        if (isString(row.data) && mentions(transcript.parse(JSON.parse(row.data)), candidates)) return true;
      }
    }
    return false;
  } finally {
    db.close();
  }
}
