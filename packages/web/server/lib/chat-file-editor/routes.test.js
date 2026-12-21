import { mkdtemp, mkdir, open, stat, writeFile, readFile, readdir, symlink, unlink, rm, link } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { registerChatFileEditorRoutes } from './routes.js';
import { validWindowsPath } from './paths.js';
import { referenced } from './references.js';
import { editFile, saveWindowsFile } from './files.js';
import { createUiAuth } from '../ui-auth/ui-auth.js';
import { createTunnelAuth } from '../tunnels/tunnel-auth.js';
import { createDesktopLocalClientToken, trustDesktopLocalClientToken, revokeDesktopLocalClient } from '../client-auth/desktop-local-token.js';

const windows = process.platform === 'win32';
let root, directory, outside, auth, post, settings, session, env;
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'editor-test-'));
  directory = path.join(root, 'work');
  await mkdir(directory);
  outside = path.join(root, 'global.md');
  await writeFile(outside, 'recorded');
  if (!windows) await symlink(outside, path.join(directory, 'linked.md'));
  await writeFile(path.join(directory, 'file.md'), 'first');
  await writeFile(path.join(directory, 'my notes.md'), 'encoded');
  env = { OPENCODE_DB: path.join(root, 'db') };
  const db = new DatabaseSync(env.OPENCODE_DB);
  db.exec('BEGIN');
  db.exec('CREATE TABLE session_part(session_id TEXT, type TEXT, data TEXT); CREATE TABLE session_message(session_id TEXT, type TEXT, data TEXT)');
  const insert = db.prepare('INSERT INTO session_part VALUES (?, ?, ?)');
  for (let i = 0; i < 35; i++) insert.run('ses_sample', 'text', JSON.stringify({ text: 'file.md.bak' }));
  insert.run('ses_sample', 'text', JSON.stringify({ text: '[notes](my%20notes.md)' }));
  insert.run('ses_sample', 'text', JSON.stringify({ text: '`../global.md` `dir/global.md`' }));
  insert.run('ses_sample', 'text', JSON.stringify({ text: '`C:\\work\\src\\one.md` [two](src/two%20words.md)' }));
  db.prepare('INSERT INTO session_part VALUES (?, ?, ?)').run('ses_sample', 'text', JSON.stringify({
    text: 'Open [test](file.md) or `linked.md` and `dir`',
  }));
  db.exec('COMMIT');
  db.close();
  const app = express();
  const password = 'test-password';
  auth = createUiAuth({ password, readSettingsFromDiskMigrated: async () => ({}) });
  app.post('/auth/session', express.json(), auth.handleSessionCreate);
  session = { id: 'ses_sample', location: { directory } };
  settings = { allowChatFileEditing: true };
  registerChatFileEditorRoutes(app, {
    client: () => ({}),
    uiAuth: auth, tunnelAuth: createTunnelAuth(), managedEnvironment: () => env,
    settings: async () => settings, getSession: async () => session,
  });
  const login = await request(app).post('/auth/session').set('Host', 'localhost').send({ password }).expect(200);
  post = (body, action = 'open') => request(app).post(`/api/chat-file-editor/ses_sample/${action}`)
    .set('Host', 'localhost').set('Cookie', login.headers['set-cookie'][0].split(';')[0])
    .send({ privileged: false, ...body });
});
afterEach(async () => {
  auth.dispose();
  await rm(root, { recursive: true, force: true });
});

it('matches encoded links and looks past unrelated substring hits', async () => {
  expect((await post({ path: 'my notes.md' }).expect(200)).body.text).toBe('encoded');
  expect((await post({ path: 'file.md' }).expect(200)).body.text).toBe('first');
});

it('allows only ordinary edits from the authenticated local desktop window without a browser session', async () => {
  const token = createDesktopLocalClientToken();
  trustDesktopLocalClientToken(token);
  const desktop = (data, action) => post({ path: 'file.md', ...data }, action)
    .set('Cookie', '').set('Authorization', `Bearer ${token}`)
    .set('Origin', 'openchamber-ui://app').set('Sec-Fetch-Site', 'cross-site');
  try {
    const opened = await desktop({}).expect(200);
    await desktop({ version: opened.body.version, text: 'updated', confirmedOutside: false }, 'save').expect(200);
    settings.allowPrivilegedChatFileEditing = true;
    await desktop({ privileged: true }).expect(403);
    await desktop({}).set('Origin', 'https://other.invalid').expect(403);
  } finally {
    revokeDesktopLocalClient();
  }
  await desktop({}).expect(403);
});

it('matches Windows paths in serialized chat without authorizing another directory', async () => {
  const mentioned = name => referenced(env.OPENCODE_DB, 'ses_sample', 'C:\\work', name, path.win32);
  expect(await mentioned('C:/work/src/one.md')).toBe(true);
  expect(await mentioned('src\\two words.md')).toBe(true);
  expect(await mentioned('D:/work/src/two words.md')).toBe(false);
  expect(await mentioned('one.md')).toBe(false);
  expect(await mentioned('C:/work/src/one')).toBe(false);
});

it('allows local Windows paths and rejects devices, streams, aliases and ambiguous roots', () => {
  for (const name of ['C:/work/src/one.md', 'src\\two words.md', '../file.md', 'D:\\']) {
    expect(validWindowsPath(name), name).toBe(true);
  }
  for (const name of ['//host/share', '\\\\?\\C:\\work', '\\\\.\\pipe\\name', 'C:relative', '/root', '\\root',
    'file.md:stream', 'CON.txt', 'x/aux .md', 'COM¹', 'src\\Lpt2.log', 'dir.\\file', 'dir /x', 'file:///C:/x', 'a\0b']) {
    expect(validWindowsPath(name), name).toBe(false);
  }
});

it('requires confirmation on each outside save', async () => {
  const path = windows ? '../global.md' : 'linked.md';
  const { body } = await post({ path }).expect(200);
  expect(body).toMatchObject({ outside: true, path: outside, text: 'recorded' });
  const draft = { path, version: body.version, text: 'new', confirmedOutside: false };
  await post(draft, 'save').expect(400, { error: 'confirmation-required' });
  expect(await readFile(outside, 'utf8')).toBe('recorded');
  const saved = await post({ ...draft, confirmedOutside: true }, 'save').expect(200);
  expect(await readFile(outside, 'utf8')).toBe('new');
  await post({ ...draft, version: saved.body.version }, 'save').expect(400);
  await post({ ...draft, confirmedOutside: true }, 'save').expect(409);
});

it('saves inside directly but blocks stale and revoked writes', async () => {
  const file = 'file.md';
  const { body } = await post({ path: file }).expect(200);
  const draft = { path: file, version: body.version, text: 'changed', confirmedOutside: false };
  const saved = await post(draft, 'save').expect(200);
  expect((await post({ path: file }).expect(200)).body).toEqual(saved.body);
  const second = await post({ ...draft, version: saved.body.version }, 'save').expect(200);
  await writeFile(path.join(directory, file), 'external');
  await post({ ...draft, version: second.body.version }, 'save').expect(409);
  settings.allowChatFileEditing = false;
  await post(draft, 'save').expect(403);
  expect(await readFile(path.join(directory, file), 'utf8')).toBe('external');
});

it('rejects a draft after switching service even with the same session and paths', async () => {
  const file = 'file.md';
  const { body } = await post({ path: file }).expect(200);
  env = { ...env };
  await post({ path: file, version: body.version, text: 'wrong', confirmedOutside: false }, 'save').expect(409);
  expect(await readFile(path.join(directory, file), 'utf8')).toBe('first');
});

it('leaves the original intact when the service disappears before commit', async () => {
  const file = { path: 'file.md', privileged: false };
  const { version } = await editFile(directory, file, 'test', () => true);
  const before = await readdir(directory);
  let active = true;
  await expect(editFile(directory, { ...file, version, text: 'wrong' }, 'test', () => {
    const current = active;
    active = false;
    return current;
  })).rejects.toThrow('conflict');
  expect(await readdir(directory)).toEqual(before);
  expect(await readFile(path.join(directory, file.path), 'utf8')).toBe('first');
});

async function windowsSave(text, prepare = () => {}) {
  const file = path.join(directory, 'file.md');
  const handle = await open(file, 'r+');
  try {
    const current = await handle.stat({ bigint: true });
    const original = await readFile(file);
    await prepare(handle, file);
    return await saveWindowsFile(handle, file, current, original, Buffer.from(text), () => true);
  } finally {
    await handle.close();
  }
}

it('keeps the Windows file identity and returns the timestamps visible after close', async () => {
  const file = path.join(directory, 'file.md');
  const before = await stat(file, { bigint: true });
  if (windows) await writeFile(`${file}:metadata`, 'retain');
  for (const text of ['extended', 'x', '']) {
    const saved = await windowsSave(text);
    const disk = await stat(file, { bigint: true });
    expect(disk.ino).toBe(before.ino);
    expect(saved.mtimeNs).toBe(disk.mtimeNs);
    expect(saved.ctimeNs).toBe(disk.ctimeNs);
    expect(await readFile(file, 'utf8')).toBe(text);
  }
  if (windows) expect(await readFile(`${file}:metadata`, 'utf8')).toBe('retain');
});

it('restores Windows bytes after a partial write or failed sync', async () => {
  await expect(windowsSave('extended', handle => {
    const write = handle.write.bind(handle);
    vi.spyOn(handle, 'write').mockImplementationOnce(async bytes => {
      await write(bytes, 0, 2, 0);
      throw new Error('partial');
    });
  })).rejects.toThrow('partial');
  expect(await readFile(path.join(directory, 'file.md'), 'utf8')).toBe('first');
  await expect(windowsSave('extended', handle => {
    const write = handle.write.bind(handle);
    vi.spyOn(handle, 'write').mockImplementationOnce(bytes => write(bytes, 0, 2, 0))
      .mockResolvedValueOnce({ bytesWritten: 0 });
  })).rejects.toThrow('unavailable');
  expect(await readFile(path.join(directory, 'file.md'), 'utf8')).toBe('first');
  await expect(windowsSave('x', handle => {
    vi.spyOn(handle, 'sync').mockRejectedValueOnce(new Error('sync'));
  })).rejects.toThrow('sync');
  expect(await readFile(path.join(directory, 'file.md'), 'utf8')).toBe('first');
});

it('preserves a competing Windows edit before writing or during recovery', async () => {
  await expect(windowsSave('draft', (_, file) => writeFile(file, 'other'))).rejects.toThrow('conflict');
  await expect(windowsSave('draft', (handle, file) => {
    vi.spyOn(handle, 'sync').mockImplementationOnce(async () => {
      await writeFile(file, 'newer');
      throw new Error('sync');
    });
  })).rejects.toThrow('conflict');
  expect(await readFile(path.join(directory, 'file.md'), 'utf8')).toBe('newer');
  await expect(windowsSave('draft', (handle, file) => {
    const sync = handle.sync.bind(handle);
    vi.spyOn(handle, 'sync').mockImplementationOnce(async () => {
      await sync();
      await writeFile(file, 'later');
    });
  })).rejects.toThrow('conflict');
  expect(await readFile(path.join(directory, 'file.md'), 'utf8')).toBe('later');
});

it('refuses multiply linked files', async () => {
  await link(path.join(directory, 'file.md'), path.join(root, 'alias'));
  await post({ path: 'file.md' }).expect(400, { error: 'unsupported' });
});

it.skipIf(windows)('rejects a retargeted symlink', async () => {
  const file = 'file.md';
  const linked = await post({ path: 'linked.md' }).expect(200);
  await unlink(path.join(directory, 'linked.md'));
  await symlink(file, path.join(directory, 'linked.md'));
  await post({ text: 'wrong', path: 'linked.md', version: linked.body.version, confirmedOutside: true }, 'save').expect(409);
  expect(await readFile(path.join(directory, file), 'utf8')).toBe('first');
});

it.runIf(windows)('rejects junctions and cannot invoke elevation', async () => {
  const file = path.join(directory, 'file.md');
  await post({ path: file }).expect(200);
  await post({ path: file.replaceAll('\\', '/') }).expect(200);
  await symlink(root, path.join(directory, 'dir'), 'junction');
  await post({ path: 'dir\\global.md' }).expect(403);
  settings.allowPrivilegedChatFileEditing = true;
  await post({ path: 'file.md', privileged: true }).expect(400, { error: 'privileged-unavailable' });
});

it('refuses arbitrary paths, cross-origin requests, disabled privileges, spaces and anonymous requests', async () => {
  const file = { path: 'file.md' };
  await post({ path: outside }).expect(403);
  await post(file).set('Origin', 'https://other.invalid').expect(403);
  await post({ ...file, privileged: true }).expect(403);
  await post(file).set('Cookie', '').expect(403);
  session.location.workspaceID = 'space_1';
  await post(file).expect(403);
});

it.runIf(process.platform === 'linux')('enforces privileged confirmation and reference checks before calling sudo', async () => {
  settings.allowPrivilegedChatFileEditing = true;
  const draft = { path: 'file.md', privileged: true, version: 'old', text: 'new', confirmedOutside: false };
  await post(draft, 'save').expect(400, { error: 'confirmation-required' });
  const confirmed = { ...draft, confirmedPrivileged: true };
  await post({ ...confirmed, path: '../global.md' }, 'save').expect(400, { error: 'confirmation-required' });
  await post({ ...confirmed, path: 'unreferenced' }, 'save').expect(403);
  await post(confirmed, 'save').set('Cookie', '').expect(403);
  vi.stubEnv('OPENCHAMBER_ENTERPRISE_MODE', '1');
  try {
    await post(confirmed, 'save').expect(403);
  } finally {
    vi.unstubAllEnvs();
  }
  settings.allowPrivilegedChatFileEditing = false;
  await post(confirmed, 'save').expect(403);
  expect(await readFile(path.join(directory, 'file.md'), 'utf8')).toBe('first');
});

it('accepts a rewritten Host only for same-origin requests on the local dev server', async () => {
  const proxied = site => post({ path: 'file.md' }).set('Origin', 'http://localhost:5180').set('Sec-Fetch-Site', site);
  try {
    vi.stubEnv('OPENCHAMBER_ELECTRON_DEV', '0');
    vi.stubEnv('OPENCHAMBER_ALLOW_DEV_ORIGINS', '0');
    await proxied('same-origin').expect(403);
    vi.stubEnv('OPENCHAMBER_ALLOW_DEV_ORIGINS', '1');
    await proxied('same-origin').expect(200);
    await proxied('cross-site').expect(403);
    await proxied('same-origin').set('Origin', 'https://other.invalid').expect(403);
  } finally {
    vi.unstubAllEnvs();
  }
});
