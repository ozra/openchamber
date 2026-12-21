import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { isRecord, isString } from '../shared/object-guards.js';
import { openViewerDatabase, readInstructionBaseline } from '../instruction-viewer/reader.js';
import { validWindowsPath } from './paths.js';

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

export async function referenced(dbPath: string, sessionID: string, directory: string, requested: string, paths = path) {
  const windows = paths.sep === '\\';
  const absolute = paths.resolve(directory, requested);
  const baseline = await readInstructionBaseline({ dbPath, sessionID });
  if (baseline.rows.some(row => row.path && (!windows || validWindowsPath(row.path))
    && paths.resolve(directory, row.path) === absolute)) return true;
  const names = new Set([absolute, requested, pathToFileURL(absolute, { windows }).href]);
  const relative = paths.relative(directory, absolute);
  if (relative && !relative.startsWith('..') && paths.resolve(directory, relative) === absolute) {
    names.add(relative);
    names.add(`./${relative}`);
  }
  for (const name of [...names]) {
    const forward = windows ? name.replaceAll('\\', '/') : name;
    if (windows) {
      names.add(forward);
      names.add(forward.replaceAll('/', '\\'));
    }
    const encoded = forward.split('/').map(encodeURIComponent).join('/');
    names.add(encoded);
    if (windows) names.add(encoded.replace(/^([a-z])%3A\//i, '$1:/'));
  }
  const candidates = [...names].filter(Boolean);
  const needles = candidates.map(name => JSON.stringify(name).slice(1, -1));
  const db = openViewerDatabase(dbPath);
  try {
    db.exec('PRAGMA query_only = ON; PRAGMA busy_timeout = 0');
    for (const table of ['session_part', 'session_message']) {
      const filters = candidates.map(() => 'instr(data, ?) > 0').join(' OR ');
      const rows = db.prepare(`SELECT data FROM ${table} WHERE session_id = ? AND type != 'reasoning'
        AND length(data) <= 2097152 AND (${filters})`).iterate(sessionID, ...needles);
      for (const row of rows) {
        if (isString(row.data) && mentions(transcript.parse(JSON.parse(row.data)), candidates)) return true;
      }
    }
    return false;
  } finally {
    db.close();
  }
}
