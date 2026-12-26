import * as privateDirectory from './private-directory.js';
import { createDiagnostics, dictationEvents } from './diagnostics.js';
import { EventEmitter, once } from 'node:events';
import http from 'node:http';
import { mkdtemp, readFile, stat, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createDictationRuntime } from './runtime.js';
import { clientConnections, rememberRequestClient } from '../client-auth/client-connections.js';

let modelsDir;
const runtimes = [];

beforeEach(async () => {
  modelsDir = await mkdtemp(path.join(os.tmpdir(), 'dictation-runtime-'));
});

afterEach(async () => {
  for (const runtime of runtimes.splice(0)) runtime.stop();
  await rm(modelsDir, { recursive: true, force: true });
});

function setup() {
  const routes = new Map();
  const app = {
    post: (path, ...handlers) => routes.set(path, handlers.at(-1)),
    get: (path, handler) => routes.set(path, handler),
    delete: (path, handler) => routes.set(`DELETE ${path}`, handler),
  };
  const server = new EventEmitter();
  const rejectWebSocketUpgrade = vi.fn();
  const runtime = createDictationRuntime({
    app,
    server,
    express: { json: () => () => {} },
    isRequestOriginAllowed: () => false,
    rejectWebSocketUpgrade,
    modelsDir,
  });
  runtimes.push(runtime);
  return { routes, server, rejectWebSocketUpgrade };
}

function response() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    setHeader: vi.fn(),
    send: vi.fn(),
  };
}

describe('dictation runtime boundaries', () => {
  it('keeps rejection of missing, non-string and blank speech text', async () => {
    const { routes } = setup();
    const speak = routes.get('/api/dictation/tts/speak');
    for (const body of [null, undefined, false, 2, 'text', [], { text: '  ' }, { text: 42 }]) {
      const res = response();
      await speak({ body }, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'Text is required' });
    }
  });

  it('keeps inherited speech fields and arbitrary rejection messages', async () => {
    const { routes } = setup();
    const speak = routes.get('/api/dictation/tts/speak');
    for (const rejection of [{ message: 42 }, null, { message: '' }]) {
      const body = Object.create({
        text: 'inherited',
        get model() { throw rejection; },
      });
      const res = response();
      await speak({ body }, res);
      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        error: rejection?.message || 'Failed to synthesize speech',
      });
    }
  });

  it('reads status with unchecked query values without downloading models', async () => {
    const { routes } = setup();
    const res = response();
    await routes.get('/api/dictation/status')({
      query: { provider: 'openai-compatible', localModel: ['not-a-model'] },
    }, res);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      provider: 'openai-compatible',
      available: true,
      models: expect.arrayContaining([expect.objectContaining({ installed: false })]),
    }));
  });

  it('keeps opaque-origin and refused-origin upgrade rejection', async () => {
    const { server, rejectWebSocketUpgrade } = setup();
    const socket = {};
    server.emit('upgrade', {
      url: '/api/dictation/ws', headers: { origin: 'null' },
    }, socket, Buffer.alloc(0));
    expect(rejectWebSocketUpgrade).toHaveBeenCalledWith(socket, 403, 'Invalid origin');
    rejectWebSocketUpgrade.mockClear();
    server.emit('upgrade', {
      url: '/api/dictation/ws', headers: { origin: 'https://refused.example' },
    }, socket, Buffer.alloc(0));
    await vi.waitFor(() => {
      expect(rejectWebSocketUpgrade).toHaveBeenCalledWith(socket, 403, 'Invalid origin');
    });
  });
});

const FORMAT = 'audio/pcm;rate=16000;bits=16';

const sessions = [];
let sessionCreations = 0;

class FakeSttSession extends EventEmitter {
  constructor() {
    super();
    this.requiredSampleRate = 16000;
    this.commits = 0;
    this.closed = false;
    this.segmentCounter = 0;
  }

  appendPcm16() {}

  commit() {
    const segmentId = `seg-${this.segmentCounter}`;
    this.segmentCounter += 1;
    this.commits += 1;
    this.emit('committed', { segmentId, previousSegmentId: null });
    setImmediate(() => {
      this.emit('transcript', { segmentId, transcript: 'hello world', isFinal: true });
    });
  }

  clear() {}

  close() {
    this.closed = true;
  }
}

// The runtime is tested over its real WebSocket route, with only the speech
// provider replaced: no model, no worker, no network.
const fakeService = {
  createSttSession: async () => {
    sessionCreations += 1;
    const session = new FakeSttSession();
    sessions.push(session);
    return { session };
  },
  shutdown: () => {},
};

function loudChunkBase64(samples = 1600, amplitude = 8000) {
  const arr = new Int16Array(samples);
  for (let i = 0; i < samples; i += 1) {
    arr[i] = i % 2 === 0 ? amplitude : -amplitude;
  }
  return Buffer.from(arr.buffer).toString('base64');
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const messages = [];
    socket.on('message', (raw) => {
      messages.push(JSON.parse(raw.toString('utf8')));
    });
    socket.on('error', reject);
    socket.on('open', () => resolve({ socket, messages }));
  });
}

const send = (socket, message) => socket.send(JSON.stringify(message));

it.runIf(process.platform === 'linux')('rotates streams on a reused connection and cannot restore an old trace on late completion', async () => {
  const diagnostics = createDiagnostics(modelsDir);
  const dial = 'f'.repeat(32);
  const traces = Array.from({ length: 51 }, (_, i) => (i + 1).toString(16).padStart(32, '0'));
  diagnostics.upgrade(dial);
  diagnostics.authorized(dial);
  for (const trace of traces) {
    diagnostics.start(dial, trace);
    dictationEvents.publish(`[Dictation] trace_id=${trace} event=started`);
  }
  dictationEvents.publish(`[Dictation] trace_id=${traces[0]} event=final correction_applied=false`);
  await diagnostics.stop();
  const text = await readFile(path.join(modelsDir, 'connections.json'), 'utf8');
  expect(JSON.parse(text).map(row => row.trace_id)).toEqual(traces.slice(1));
  expect(text).not.toContain(traces[0]);
  expect(text).toContain('event=started');
});

it('bounds shutdown even if diagnostics storage hangs and ignores requests once stopped', async () => {
  vi.useFakeTimers();
  const blocked = vi.spyOn(privateDirectory, 'replayDirectory').mockImplementation(() => new Promise(() => {}));
  const diagnostics = createDiagnostics(modelsDir);
  const report = { dial_id: 'a'.repeat(32), age_ms: 10, phases: [{ event: 'close', elapsed_ms: 9 }] };
  try {
    expect(diagnostics.failure(report)).toBe(true);
    expect(blocked).toHaveBeenCalledOnce();
    const stopped = diagnostics.stop();
    expect(diagnostics.failure(report)).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    await stopped;
  } finally {
    blocked.mockRestore();
    vi.useRealTimers();
  }
});

it.runIf(process.platform === 'linux')('joins the HTTP report to a real upgrade and rotates private diagnostics after fifty attempts', async () => {
  vi.stubEnv('OCH_DICTATION_REPLAY_DIR', modelsDir);
  const app = express();
  const server = http.createServer(app);
  const runtime = createDictationRuntime({
    app, server, express, modelsDir, service: fakeService,
    isRequestOriginAllowed: async () => true,
    rejectWebSocketUpgrade: socket => socket.destroy(),
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `127.0.0.1:${server.address().port}/api/dictation`;
  const post = async (n, extra = {}) => (await fetch(`http://${base}/connection-failure`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dial_id: n.toString(16).padStart(32, '0'), age_ms: 0, phases: [{ event: 'connect_timeout', elapsed_ms: 10002 }], ...extra }),
  })).status;
  const file = path.join(modelsDir, 'connections.json');
  const read = async () => JSON.parse(await readFile(file, 'utf8'));
  try {
    const { socket, messages } = await connect(`ws://${base}/ws?dial_id=${'1'.padStart(32, '0')}&ignored=private`);
    await vi.waitFor(() => expect(messages.some(m => m.type === 'ready')).toBe(true));
    expect(await post(1)).toBe(204);
    expect(await post(1, { text: 'private' })).toBe(400);
    expect(await post(1, { phases: [{ event: 'private', elapsed_ms: 1 }] })).toBe(400);
    await vi.waitFor(async () => {
      const rows = await read();
      expect(rows).toHaveLength(1);
      expect(rows[0].events.map(e => e.event)).toEqual(['upgrade_received', 'upgrade_authorized', 'connection=1 event=ready', 'client_failure']);
      expect(rows[0].phases[0].elapsed_ms).toBe(10002);
      expect(JSON.stringify(rows)).not.toContain('private');
    });
    expect((await stat(file)).mode & 0o777).toBe(0o600);
    const retained = Array.from({ length: 50 }, (_, i) => i + 2);
    for (const n of retained) expect(await post(n)).toBe(204);
    expect(await post(1, { age_ms: 60000 })).toBe(204);
    for (const n of [5, 6, 7]) {
      const denied = new WebSocket(`ws://${base}/ws?dial_id=${String(n).repeat(32)}`, { origin: 'null' });
      await once(denied, 'error');
    }
    socket.close();
    await once(socket, 'close');
    await runtime.stop();
    expect((await read()).map(row => row.dial_id)).toEqual(retained.map(n => n.toString(16).padStart(32, '0')));
  } finally {
    vi.unstubAllEnvs();
    await runtime.stop();
    server.close();
  }
});

describe('dictation runtime', () => {
  let server;
  let runtime;
  let url;

  beforeAll(async () => {
    const app = express();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    url = `ws://127.0.0.1:${port}/api/dictation/ws`;
    runtime = createDictationRuntime({
      app,
      server,
      express,
      uiAuthController: null,
      isRequestOriginAllowed: async () => true,
      rejectWebSocketUpgrade: (socket, status, message) => {
        socket.write(`HTTP/1.1 ${status} ${message}\r\n\r\n`);
        socket.destroy();
      },
      modelsDir: path.join(os.tmpdir(), 'openchamber-dictation-runtime-test'),
      service: fakeService,
    });
  });

  afterAll(() => {
    runtime?.stop();
    server?.close();
  });

  it('answers a repeated start of a finished dictation with the same final', async () => {
    const logs = vi.spyOn(dictationEvents, 'publish');
    const create = vi.spyOn(fakeService, 'createSttSession');
    const { socket, messages } = await connect(url);
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'ready')).toBe(true));

    const spoof = 'a'.repeat(32);
    send(socket, { type: 'start', dictationId: 'd1', format: FORMAT, trace_id: spoof,
      options: { provider: 'local', traceId: spoof, language: 'private-language' } });
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'ack')).toBe(true));
    send(socket, { type: 'chunk', dictationId: 'd1', seq: 0, audio: loudChunkBase64() });
    send(socket, { type: 'finish', dictationId: 'd1', finalSeq: 0 });

    await vi.waitFor(() => expect(messages.some((m) => m.type === 'final')).toBe(true));
    const first = messages.find((m) => m.type === 'final');
    expect(first.text).toBe('hello world');
    const trace = messages.find(m => m.type === 'trace').trace_id;
    expect(trace).toMatch(/^[a-f0-9]{32}$/);
    expect(trace).not.toBe(spoof);
    expect(create.mock.calls[0][1]).toBe(trace);
    expect(logs).toHaveBeenCalledWith(expect.stringContaining(`trace_id=${trace} event=start correction_requested=false`));
    expect(logs).toHaveBeenCalledWith(`[Dictation] trace_id=${trace} event=final correction_applied=false`);
    expect(JSON.stringify(logs.mock.calls)).not.toMatch(/hello world|private-language|a{32}/);
    logs.mockRestore();
    create.mockRestore();
    expect(sessionCreations).toBe(1);

    const closed = once(socket, 'close');
    socket.terminate();
    await closed;
    const reconnected = await connect(url);
    send(reconnected.socket, { type: 'start', dictationId: 'd1', format: FORMAT, options: { provider: 'local' } });

    await vi.waitFor(() => expect(reconnected.messages.some((m) => m.type === 'final')).toBe(true));
    const second = reconnected.messages.find((m) => m.type === 'final');
    expect(second.dictationId).toBe('d1');
    expect(second.text).toBe('hello world');
    // No second stream, no second transcription session.
    expect(sessionCreations).toBe(1);
    expect(reconnected.messages.some((m) => m.type === 'error')).toBe(false);

    reconnected.socket.close();
  });

  it('does not answer a different id from the cache', async () => {
    const { socket, messages } = await connect(url);
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'ready')).toBe(true));

    // Finish d5 so the runtime holds its final in the cache.
    send(socket, { type: 'start', dictationId: 'd5', format: FORMAT, options: { provider: 'local' } });
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'ack')).toBe(true));
    send(socket, { type: 'chunk', dictationId: 'd5', seq: 0, audio: loudChunkBase64() });
    send(socket, { type: 'finish', dictationId: 'd5', finalSeq: 0 });
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'final')).toBe(true));
    const creationsBefore = sessionCreations;

    send(socket, { type: 'start', dictationId: 'd2', format: FORMAT, options: { provider: 'local' } });
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'ack' && m.dictationId === 'd2')).toBe(true));

    // A fresh id gets a fresh stream, not the finished text of d5.
    expect(sessionCreations).toBe(creationsBefore + 1);
    expect(messages.filter((m) => m.type === 'final').map((m) => m.dictationId)).toEqual(['d5']);

    send(socket, { type: 'cancel', dictationId: 'd2' });
    socket.close();
  });

  it('forgets a finished dictation when the client cancels it', async () => {
    const { socket, messages } = await connect(url);
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'ready')).toBe(true));

    send(socket, { type: 'start', dictationId: 'd4', format: FORMAT, options: { provider: 'local' } });
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'ack')).toBe(true));
    send(socket, { type: 'chunk', dictationId: 'd4', seq: 0, audio: loudChunkBase64() });
    send(socket, { type: 'finish', dictationId: 'd4', finalSeq: 0 });
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'final')).toBe(true));

    const creationsBefore = sessionCreations;
    send(socket, { type: 'cancel', dictationId: 'd4' });
    send(socket, { type: 'start', dictationId: 'd4', format: FORMAT, options: { provider: 'local' } });

    // The cancel dropped the cached text, so the start opens a fresh stream
    // instead of answering with the old final.
    await vi.waitFor(() => expect(sessionCreations).toBe(creationsBefore + 1));
    expect(messages.filter((m) => m.type === 'final').length).toBe(1);

    send(socket, { type: 'cancel', dictationId: 'd4' });
    socket.close();
  });

  it('tells a client that its stream is gone, on whichever socket asks', async () => {
    const { socket, messages } = await connect(url);
    const released = () => messages.filter((m) => m.reasonCode === 'stream_released').length;
    send(socket, { type: 'finish', dictationId: 'gone', finalSeq: 0 });
    await vi.waitFor(() => expect(released()).toBe(1));
    send(socket, { type: 'chunk', dictationId: 'gone', seq: 0, audio: loudChunkBase64() });
    await vi.waitFor(() => expect(released()).toBe(2));
    socket.close();
  });

  // Last: it shuts the runtime down.
  it('closes the open transcription sessions when the runtime stops', async () => {
    const { socket, messages } = await connect(url);
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'ready')).toBe(true));

    send(socket, { type: 'start', dictationId: 'd3', format: FORMAT, options: { provider: 'local' } });
    await vi.waitFor(() => expect(messages.some((m) => m.type === 'ack')).toBe(true));
    const session = sessions[sessions.length - 1];
    expect(session.closed).toBe(false);

    runtime.stop();

    expect(session.closed).toBe(true);
    socket.close();
  });
});

describe('dictation sockets of a client', () => {
  it('close when the client is revoked', async () => {
    const app = express();
    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const runtime = createDictationRuntime({
      app,
      server,
      express,
      uiAuthController: {
        enabled: true,
        ensureSessionToken: async (req) => {
          rememberRequestClient(req, 'client:dictation-phone');
          return 'client:dictation-phone';
        },
      },
      isRequestOriginAllowed: async () => true,
      rejectWebSocketUpgrade: (socket, status, message) => {
        socket.write(`HTTP/1.1 ${status} ${message}\r\n\r\n`);
        socket.destroy();
      },
      modelsDir: path.join(os.tmpdir(), 'openchamber-dictation-runtime-test'),
      service: fakeService,
    });
    try {
      const { socket } = await connect(`ws://127.0.0.1:${server.address().port}/api/dictation/ws`);
      const closed = once(socket, 'close');
      expect(clientConnections.closeClient('dictation-phone')).toBe(1);
      await closed;
    } finally {
      runtime.stop();
      server.close();
    }
  });
});
