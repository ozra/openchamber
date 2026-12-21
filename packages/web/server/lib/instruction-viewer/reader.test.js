import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readInstructionBaseline } from './reader.js';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
let dir;
let dbPath;
let db;
const read = () => readInstructionBaseline({ dbPath, sessionID: 'ses_test' });

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'instruction-reader-'));
  dbPath = join(dir, 'fixture.db');
  db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE instruction_state(session_id TEXT PRIMARY KEY, initial_values TEXT, current_values TEXT);
    CREATE TABLE instruction_blob(hash TEXT PRIMARY KEY, value TEXT);
  `);
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

// Fixtures supply object keys in canonical order unless specified.
function blob(value, canonical = JSON.stringify(value)) {
  const hash = createHash('sha256').update(canonical).digest('hex');
  db.prepare('INSERT INTO instruction_blob VALUES (?, ?)').run(hash, JSON.stringify(value));
  return hash;
}

function state(manifest) {
  db.prepare('INSERT INTO instruction_state VALUES (?, ?, ?)').run('ses_test', JSON.stringify(manifest), '{}');
}

it('anchors the retained manifest only after the latest completed compaction, never a failed or future one', async () => {
  state({ 'core/date': blob('Today') });
  db.exec(`
    ALTER TABLE instruction_state ADD COLUMN epoch_start INTEGER DEFAULT 3;
    CREATE TABLE session_message(session_id TEXT, id TEXT, type TEXT, seq INTEGER, data TEXT);
    INSERT INTO session_message VALUES ('ses_test','first','user',4,'{}'),('ses_other','foreign','user',1,'{}');
  `);
  expect((await read()).boundaries).toEqual({ first: 'first', compactions: [], active: null });
  db.exec(`
    INSERT INTO session_message VALUES
      ('ses_test','second','compaction',20,'{"status":"completed"}'),
      ('ses_test','old','compaction',10,'{"status":"completed"}'),
      ('ses_test','failed','compaction',23,'{"status":"failed"}'),
      ('ses_test','running','compaction',24,'{"status":"running"}'),
      ('ses_other','foreign','compaction',40,'{"status":"completed"}');
  `);
  expect(await read()).toMatchObject({ status: 'unavailable', rows: [] });
  db.exec('UPDATE instruction_state SET epoch_start = 22');
  expect(await read()).toMatchObject({
    status: 'ok', boundaries: { first: 'first', compactions: ['old', 'second'], active: 'second' },
  });
});

it('uses only the selected epoch and renders sources in SessionContext order', async () => {
  state({
    'core/agent': blob({ active: 'Selected', changed: 'Other', id: 'writer', inactive: 'Old' }),
    'api/openchamber.guidance': blob('Guidance'),
    'core/date': blob('Monday'),
    'core/instructions': blob([{ path: '/b/NOTES.md', content: 'First' }, { path: '/a/AGENTS.md', content: 'Second' }],
      '[{"content":"First","path":"/b/NOTES.md"},{"content":"Second","path":"/a/AGENTS.md"}]'),
    'core/skill-guidance': blob([{ description: 'Read files', id: 'read', name: 'Reader' }]),
    'core/codemode': blob({ namespaces: [{ entries: [{ line: '  - tools.sample()', path: 'sample.run' }],
      name: 'sample', tools: ['sample.run', 'sample.other'] }], total: 2 }),
  });
  const result = await read();
  expect(result.status).toBe('ok');
  expect(result.orderKnown).toBe(true);
  expect(result.rows.map((row) => row.text)).toEqual([
    expect.stringContaining('- sample (2 tools, 1 shown)\n  - tools.sample()'),
    expect.stringContaining('<name>Reader</name>'),
    'Instructions from: /b/NOTES.md\nFirst',
    'Instructions from: /a/AGENTS.md\nSecond',
    "Today's date: Monday",
    '<context key="openchamber.guidance">\nGuidance\n</context>',
    'Selected',
  ]);
  expect(result.rows[2]).toMatchObject({ label: 'NOTES.md', path: '/b/NOTES.md' });
  expect(new Set(result.rows.map((row) => row.id)).size).toBe(result.rows.length);
});

it('renders stored Code Mode blocks and 2.6.3 sources in session order without exposing secret names', async () => {
  state({
    'core/secrets': blob([{ name: 'EXAMPLE', scope: 'project' }]),
    'core/cwd-instructions': blob([{ content: 'Local', path: '/dir/AGENTS.md' }, { content: 'More', path: '/dir/NOTES.md' }]),
    'core/temp-dir': blob('C:\\Temp\\opencode'),
    'core/environment': blob('<env/>'),
    'core/machines/v2': blob([{ availability: 'needs-you', name: 'desktop' }, { availability: 'usable', name: 'build' }]),
    'core/codemode-agents': blob('Delegate here'),
    'core/codemode': blob({
      blocks: [
        { _tag: 'tool', path: ['run'], text: '- run()' },
        { _tag: 'other', text: 'Other tools' },
        { _tag: 'unlisted', path: ['inspect'], text: '- inspect' },
        { _tag: 'more', text: 'More tools' },
        { _tag: 'namespace', path: ['sample'], text: '- sample' },
        { _tag: 'tool', path: ['sample', 'read'], text: '  - sample.read()' },
      ],
      header: 'Stored header',
    }),
  });
  const result = await read();
  expect(result).toMatchObject({ status: 'ok', orderKnown: true });
  expect(result.rows.map(row => row.text)).toEqual([
    'Stored header\n\n## Tools\n\n- run()\nOther tools\n- inspect\nMore tools\n\n## Namespaces\n\nA namespace is not a tool. Call `search({ namespace })` to find its tools.\n- sample\n  - sample.read()',
    'Delegate here',
    expect.stringMatching(/^Other machines are available: build\.\n.*Only these listed machines.*\nThese machines can't be used until someone acts on that machine or this server: desktop\.$/),
    expect.stringContaining('<env/>'),
    'Prefer C:\\Temp\\opencode over generic system temporary directories such as /tmp; it is pre-created and approved for external access.',
    'Instructions from: /dir/AGENTS.md\nLocal',
    'Instructions from: /dir/NOTES.md\nMore',
    '',
  ]);
  expect(result.rows.at(-1)).toEqual({ id: 'core/secrets', label: 'core/secrets', text: '', protected: true });
});

it('keeps verified files when a new catalog block cannot be rendered', async () => {
  state({
    'core/codemode': blob({ blocks: [{ _tag: 'future', text: 'Unverified' }], header: 'Unknown' }),
    'core/cwd-instructions': blob({ content: 'Local', path: '/dir/AGENTS.md' }),
  });
  expect(await read()).toMatchObject({
    status: 'partial', orderKnown: true, rows: [{ id: 'core/cwd-instructions/0', path: '/dir/AGENTS.md' }],
  });
});

it('retains verified siblings and excludes unknown, protected, corrupt and missing sources', async () => {
  const corrupt = blob('Original');
  db.prepare('UPDATE instruction_blob SET value = ? WHERE hash = ?').run('"Changed"', corrupt);
  state({
    'core/environment': corrupt,
    'core/skill-guidance': 'a'.repeat(64),
    'core/codemode': blob({ namespaces: [{ count: 1, entries: [], name: 'old' }], shown: 0, total: 1 }),
    'core/instructions': blob([
      { content: 'Hidden', path: '/hidden', protected: true },
      { content: 'password=example-value', path: '/private' },
      { content: 'Visible', path: '/public' },
    ]),
    'api/unknown': blob('Private'),
    'core/agent': blob({ active: 'Wrong shape' }),
  });
  expect(await read()).toEqual({
    status: 'partial', orderKnown: false,
    rows: [
      { id: 'core/instructions/0', label: 'core/instructions', text: '', protected: true },
      { id: 'core/instructions/1', label: 'core/instructions', text: '', protected: true },
      { id: 'core/instructions/2', label: 'public', path: '/public', text: 'Instructions from: /public\nVisible' },
    ],
  });
});

it('reports partial when no referenced blob survives, unsupported for an unknown codec', async () => {
  const hash = blob({ invalid: true });
  state({ 'core/date': hash });
  expect((await read()).status).toBe('unsupported');
  db.exec("UPDATE instruction_blob SET value = 'broken'");
  expect((await read()).status).toBe('partial');
  db.exec('DELETE FROM instruction_blob');
  expect((await read()).status).toBe('partial');
});

it('distinguishes absent state, unknown encoding and incompatible schema', async () => {
  state({ 'core/date': blob('Other session') });
  expect((await readInstructionBaseline({ dbPath, sessionID: 'ses_other' })).status).toBe('missing');
  db.exec("UPDATE instruction_state SET initial_values = 'invalid'");
  expect((await read()).status).toBe('unsupported');
  db.exec('ALTER TABLE instruction_blob RENAME COLUMN value TO payload');
  expect((await read()).status).toBe('unsupported');
  db.exec('DROP TABLE instruction_state');
  expect((await read()).status).toBe('unsupported');
});

it('fails quietly on an exclusive lock or absent file without creating it', async () => {
  db.exec('BEGIN EXCLUSIVE');
  expect(await read()).toEqual({ status: 'unavailable', rows: [], orderKnown: false });
  const absent = join(dir, 'absent.db');
  expect((await readInstructionBaseline({ dbPath: absent, sessionID: 'ses_test' })).status).toBe('unavailable');
  expect(existsSync(absent)).toBe(false);
});
