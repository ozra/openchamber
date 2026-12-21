import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import request from 'supertest';
import { expect, it, vi } from 'vitest';
import { registerSessionHostRoutes } from '../session-host-routes.js';
import { createTunnelAuth } from '../tunnels/tunnel-auth.js';
import { createUiAuth } from '../ui-auth/ui-auth.js';

it('reads and edits only for the matching local shared service and session', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'shared-viewer-'));
  const file = path.join(root, 'notes.md');
  const password = 'test-password';
  const auth = createUiAuth({ password, readSettingsFromDiskMigrated: async () => ({}) });
  const app = express();
  const session = { id: 'ses_local', location: { directory: root }, projectID: 'global', time: { created: 123, updated: 456 } };
  let origin = 'http://127.0.0.1:41234';
  try {
    vi.stubEnv('OPENCODE_DB', path.join(root, 'db'));
    writeFileSync(file, 'original');
    const db = new DatabaseSync(process.env.OPENCODE_DB);
    try {
      db.exec(`CREATE TABLE session_v2(id TEXT, directory TEXT, project_id TEXT, time_created INTEGER, time_updated INTEGER, workspace_id TEXT);
        CREATE TABLE instruction_state(session_id TEXT PRIMARY KEY, initial_values TEXT, epoch_start INTEGER);
        CREATE TABLE instruction_blob(hash TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE session_message(session_id TEXT, id TEXT, type TEXT, data TEXT, seq INTEGER);
        CREATE TABLE session_part(session_id TEXT, type TEXT, data TEXT);
        INSERT INTO session_message VALUES ('ses_local', 'msg_first', 'user', '{}', 1);
        INSERT INTO session_part VALUES ('ses_local','text','{"text":"notes.md"}');`);
      db.prepare("INSERT INTO session_v2 VALUES ('ses_local', ?, 'global', 123, 456, NULL)").run(root);
    } finally { db.close(); }
    app.post('/auth/session', express.json(), auth.handleSessionCreate);
    registerSessionHostRoutes(app, {
      client: () => ({ session: { get: async () => session } }),
      uiAuth: auth, tunnelAuth: createTunnelAuth(), managedEnvironment: () => null,
      sharedOrigin: () => origin,
      settings: async () => ({ showInstructionHistory: true, allowChatFileEditing: true }),
    });
    const login = await request(app).post('/auth/session').set('Host', 'localhost').send({ password }).expect(200);
    const headers = { Host: 'localhost', Cookie: login.headers['set-cookie'][0].split(';')[0] };
    const view = () => request(app).get('/api/instruction-viewer/ses_local').set(headers);
    const edit = (action, data = {}) => request(app).post(`/api/chat-file-editor/ses_local/${action}`)
      .set(headers).send({ path: 'notes.md', privileged: false, ...data });
    expect((await view()).body.boundaries?.first).toBe('msg_first');
    const opened = await edit('open').expect(200);
    await edit('save', { version: opened.body.version, text: 'edited', confirmedOutside: false }).expect(200);
    expect(readFileSync(file, 'utf8')).toBe('edited');
    // A diverged copy keeps the ID, project, directory and creation time.
    session.time.updated++;
    expect((await view()).body.reason).toBe('database');
    await edit('open').expect(400, { error: 'unavailable' });
    session.time.updated--;
    for (origin of [null, 'https://remote.invalid']) {
      expect((await view()).body.status).toBe('unavailable');
      await edit('open').expect(403);
    }
  } finally {
    auth.dispose();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});
