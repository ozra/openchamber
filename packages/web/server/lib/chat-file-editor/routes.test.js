import { mkdtemp, mkdir, writeFile, readFile, symlink, unlink, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { registerChatFileEditorRoutes } from './routes.js';
import { createUiAuth } from '../ui-auth/ui-auth.js';
import { createTunnelAuth } from '../tunnels/tunnel-auth.js';

let root, directory, outside, auth, post, settings, session;
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'editor-test-'));
  directory = path.join(root, 'work');
  await mkdir(directory);
  outside = path.join(root, 'global.md');
  await writeFile(outside, 'recorded');
  await symlink(outside, path.join(directory, 'linked.md'));
  await writeFile(path.join(directory, 'file.md'), 'first');
  await writeFile(path.join(directory, 'my notes.md'), 'encoded');
  const env = { OPENCODE_DB: path.join(root, 'db') };
  const db = new DatabaseSync(env.OPENCODE_DB);
  db.exec('BEGIN');
  db.exec('CREATE TABLE session_part(session_id TEXT, type TEXT, data TEXT); CREATE TABLE session_message(session_id TEXT, type TEXT, data TEXT)');
  const insert = db.prepare('INSERT INTO session_part VALUES (?, ?, ?)');
  for (let i = 0; i < 35; i++) insert.run('ses_sample', 'text', JSON.stringify({ text: 'file.md.bak' }));
  insert.run('ses_sample', 'text', JSON.stringify({ text: '[notes](my%20notes.md)' }));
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

it('resolves a symlink outside and requires confirmation on each save', async () => {
  const path = 'linked.md';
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

it('saves inside directly but blocks stale, retargeted and revoked writes', async () => {
  const file = 'file.md';
  const { body } = await post({ path: file }).expect(200);
  const draft = { path: file, version: body.version, text: 'changed', confirmedOutside: false };
  const saved = await post(draft, 'save').expect(200);
  await writeFile(path.join(directory, file), 'external');
  await post({ ...draft, version: saved.body.version }, 'save').expect(409);
  const linked = await post({ path: 'linked.md' }).expect(200);
  await unlink(path.join(directory, 'linked.md'));
  await symlink(file, path.join(directory, 'linked.md'));
  await post({ ...draft, path: 'linked.md', version: linked.body.version, confirmedOutside: true }, 'save').expect(409);
  settings.allowChatFileEditing = false;
  await post(draft, 'save').expect(403);
  expect(await readFile(path.join(directory, file), 'utf8')).toBe('external');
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
