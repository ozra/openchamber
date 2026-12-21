import express from 'express';
import request from 'supertest';
import { afterEach, expect, it } from 'vitest';
import { createApiAuthGate } from '../server-frame/api-auth-gate.js';
import { createTunnelAuth } from '../tunnels/tunnel-auth.js';
import { createUiAuth } from '../ui-auth/ui-auth.js';
import { registerInstructionViewerRoutes } from './routes.js';

const endpoint = '/api/instruction-viewer/ses_example';
const selected = `${endpoint}?agent=build&provider=openai&model=gpt-astra-latest`;
const unavailable = { status: 'unavailable', rows: [], orderKnown: false };
const row = { id: 'one', label: 'Rules', text: 'Recorded instructions', path: '/project/AGENTS.md' };
const env = { XDG_DATA_HOME: '/data', OPENCODE_DB: 'instance.db' };
const session = { id: 'ses_example', location: { directory: '/project' } };
const password = 'test-password';
const controllers = [];
afterEach(() => {
  for (const controller of controllers.splice(0)) controller.dispose();
});

async function setup(overrides = {}, login = true) {
  const app = express();
  const uiAuth = createUiAuth({ password: login ? password : undefined, readSettingsFromDiskMigrated: async () => ({}) });
  controllers.push(uiAuth);
  const tunnelAuth = createTunnelAuth();
  const reads = [];
  app.post('/auth/session', express.json(), uiAuth.handleSessionCreate);
  app.use('/api', createApiAuthGate({ uiAuthController: uiAuth, tunnelAuthController: tunnelAuth }));
  registerInstructionViewerRoutes(app, {
    uiAuth, tunnelAuth,
    client: (directory) => ({
      server: { info: async () => ({ version: overrides.version ?? '2.6.3' }) },
      agent: { get: async ({ agentID }) => ({ data: { id: agentID, permissions: overrides.permissions ?? [], system: overrides.system } }) },
      model: { list: async () => ({ data: directory === '/project'
        ? ['gpt-astra-latest', 'gpt-6.3-astra', 'gpt-6.2-astra', 'gpt-astra', 'gpt-5', 'claude', 'muse', 'muse-ember', 'kimi', 'trinity', 'other']
          .map(id => ({ providerID: 'openai', id, modelID: id, name: 'Test model', ...overrides.model }))
        : [] }) },
    }),
    enabled: async () => true,
    managedEnvironment: () => env,
    getSession: async () => session,
    readInstructionBaseline: (options) => {
      reads.push(options);
      return { status: 'partial', orderKnown: false, rows: [{ ...row, blob: 'private' }], raw: 'private' };
    },
    ...overrides,
  });
  const response = login ? await request(app).post('/auth/session').set('Host', 'localhost').send({ password }).expect(200) : null;
  const cookie = response?.headers['set-cookie'][0].split(';')[0];
  const agent = { get: (url) => request(app).get(url).set('Host', 'localhost').set('Cookie', cookie ?? '') };
  return { agent, app, reads };
}

it('returns only the public baseline for an authenticated session on the managed instance', async () => {
  const { agent, app, reads } = await setup();
  await request(app).get(endpoint).expect(401);
  await agent.get(`${endpoint}?dbPath=/ignored`).expect(200).expect('Cache-Control', 'no-store')
    .expect({ status: 'partial', orderKnown: false, rows: [row] });
  expect(reads).toEqual([{ sessionID: session.id, dbPath: '/data/opencode/instance.db' }]);
});

it('reconstructs the selected versioned template with model tool policy without reading history', async () => {
  const { agent, reads } = await setup();
  const { body } = await agent.get(selected).expect(200).expect('Cache-Control', 'no-store');
  expect(body).toMatchObject({ source: 'gpt-astra-6.3', templateVersion: '2.6.3' });
  expect(body.text).toContain('Prefer dedicated tools');
  expect(body.text).not.toContain('OPENCODE_TOOL_GUIDANCE');
  expect(body.text).not.toContain('Use the edit tool');
  expect(reads).toEqual([]);
  await agent.get(selected.replace('openai', 'missing')).expect({ source: 'missing' });
  await agent.get(selected.replace('gpt-astra-latest', 'other')).expect({ source: 'missing' });
});

it('applies agent denials and the Anthropic addition to the base template', async () => {
  const { agent } = await setup({ permissions: [{ action: 'shell', resource: '*', effect: 'deny' }] });
  const { body } = await agent.get(selected.replace('gpt-astra-latest', 'claude'));
  expect(body.source).toBe('anthropic');
  expect(body.text).toContain('# Code comments');
  expect(body.text).toContain('Use the edit tool');
  expect(body.text).not.toContain('Prefer dedicated tools');
});

it('matches the installed OpenCode renderer and model policy for each template', async () => {
  const core = new URL('../../core/dist/', import.meta.resolve('@opencode/server/api'));
  const { make } = await import(new URL('session/system-prompt.js', core).href);
  const { apply } = await import(new URL('plugin/optimize.js', core).href);
  const { modelTools } = await import(new URL('tool/model-policy.js', core).href);
  const { agent } = await setup();
  for (const [id, source] of [
    ['gpt-astra-latest', 'gpt-astra-6.3'], ['gpt-6.3-astra', 'gpt-astra-6.3'], ['gpt-6.2-astra', 'gpt-6.2'],
    ['gpt-astra', 'gpt-astra'], ['gpt-5', 'gpt'], ['muse', 'meta'], ['muse-ember', 'meta-ember'],
    ['kimi', 'kimi'], ['trinity', 'trinity'], ['claude', 'anthropic'],
  ]) {
    const { body } = await agent.get(selected.replace('gpt-astra-latest', id));
    const model = { id, modelID: id, name: 'Test model' };
    const { hidden } = modelTools({ model });
    const tools = ['shell', 'write', 'edit', 'question'].filter(tool => !hidden.has(tool));
    expect(body.source).toBe(source);
    expect(body.text).toBe(apply(make(tools), model, tools));
  }
});

it('uses only the selected agent override and withholds sensitive text', async () => {
  const { agent } = await setup({ system: 'Custom rules' });
  await agent.get(selected).expect({ source: 'agent', text: 'Custom rules' });
  const protectedAgent = await setup({ system: 'password=example-only' });
  await protectedAgent.agent.get(selected).expect({ source: 'protected' });
});

it('uses the verified template revision across compatible upgrades and preserves older aliases', async () => {
  const newer = await setup({ version: '2.7.0', model: { family: 'kimi-k3' } });
  const { body } = await newer.agent.get(selected.replace('gpt-astra-latest', 'other'));
  expect(body).toMatchObject({ source: 'kimi', templateVersion: '2.6.3' });
  const older = await setup({ version: '2.4.2' });
  expect((await older.agent.get(selected)).body).toMatchObject({ source: 'gpt-6.2', templateVersion: '2.4.2' });
});

it('gates reconstruction on identity, preference and supported response shapes', async () => {
  const { agent, app } = await setup({ version: '3.0.0' });
  await request(app).get(selected).expect(401);
  await agent.get(selected).expect({ source: 'unsupported' });
  const changed = await setup({ model: { modelID: null } });
  await changed.agent.get(selected).expect({ source: 'unsupported' });
  const changedAgent = await setup({ system: { text: 'private' } });
  await changedAgent.agent.get(selected).expect({ source: 'unsupported' });
  const disabled = await setup({ enabled: async () => false });
  await disabled.agent.get(selected).expect(403);
});

it('rejects anonymous password-free clients even with a cookie', async () => {
  const { agent, reads } = await setup({}, false);
  await agent.get(endpoint).set('Cookie', 'oc_ui_session=unverified').expect(401);
  expect(reads).toEqual([]);
});

it.each([
  ['disabled preference', { enabled: async () => false }, 403],
  ['external instance', { managedEnvironment: () => null }, 200, 'service'],
  ['in-memory instance', { managedEnvironment: () => ({ OPENCODE_DB: ':memory:' }) }, 200, 'database'],
  ['restarted instance', { managedEnvironment: () => ({ ...env }) }, 200],
  ['denied lookup', { getSession: async () => { throw new Error('private'); } }, 200, 'session'],
  ['different session', { getSession: async () => ({ ...session, id: 'ses_other' }) }, 403],
  ['workspace session', { getSession: async () => ({ ...session, location: { directory: '/project', workspaceID: 'wrk_other' } }) }, 403],
  ['space session', { getSession: async () => ({ ...session, location: { directory: '/spaces/abc/repo' } }) }, 403],
])('does not read the database for a %s', async (_name, overrides, status, reason) => {
  const { agent, reads } = await setup(overrides);
  await agent.get(endpoint).expect(status).expect('Cache-Control', 'no-store').expect(reason ? { ...unavailable, reason } : unavailable);
  expect(reads).toEqual([]);
});

it('rejects malformed IDs and space requests even when space dispatch is off', async () => {
  const { agent, reads } = await setup();
  await agent.get(`${endpoint}%2Fother`).expect(400);
  await agent.get(endpoint).set('x-opencode-directory', '/spaces/abc/repo').expect(403);
  expect(reads).toEqual([]);
});

it('keeps storage errors private', async () => {
  const { agent } = await setup({ readInstructionBaseline: () => { throw new Error('private'); } });
  await agent.get(endpoint).expect(200).expect({ ...unavailable, reason: 'database' });
});

it('omits text and paths from protected records', async () => {
  const { agent } = await setup({
    readInstructionBaseline: () => ({ status: 'ok', orderKnown: true, rows: [{ ...row, protected: true }] }),
  });
  await agent.get(endpoint).expect(200).expect({
    status: 'ok', orderKnown: true, rows: [{ id: row.id, label: 'Protected', text: '', protected: true }],
  });
});
