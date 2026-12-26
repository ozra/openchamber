import { dictationEvents } from './diagnostics.js';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:http';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { createDictationRuntime } from './runtime.js';
import { NativeStreamingTranscriptionSession } from './native-streaming-session.js';
import { DictationStreamManager } from './stream-manager.js';

async function fixture(handle) {
  const server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(server, 'listening');
  server.on('connection', (socket, req) => handle(socket, req));
  return {
    baseURL: `http://127.0.0.1:${server.address().port}/v1`,
    close: () => { for (const socket of server.clients) socket.terminate(); server.close(); },
  };
}

describe('native streaming dictation', () => {
  beforeEach(() => { vi.stubEnv('OCH_DICTATION_REPLAY_DIR', undefined); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  test.runIf(process.platform === 'linux').each([false, true])('drains interrupted native capture on runtime stop (expire deadline: %s)', async (expire) => {
    const dir = await mkdtemp(join(tmpdir(), 'och-stop-'));
    vi.stubEnv('OCH_DICTATION_REPLAY_DIR', dir);
    const upstream = await fixture(socket => socket.on('message', (_, binary) => {
      if (!binary) socket.send('{"type":"ready"}');
    }));
    const app = express();
    const server = createServer(app);
    const runtime = createDictationRuntime({
      app, server, express, modelsDir: dir,
      isRequestOriginAllowed: async () => true,
      rejectWebSocketUpgrade: socket => socket.destroy(),
      service: {
        createSttSession: async (_, traceId) => {
          const session = new NativeStreamingTranscriptionSession({ baseURL: upstream.baseURL, model: 'auto', traceId });
          await session.connect();
          return { session };
        },
        shutdown: () => {},
      },
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const socket = new WebSocket(`ws://127.0.0.1:${server.address().port}/api/dictation/ws`);
    const frames = [];
    socket.on('message', raw => frames.push(JSON.parse(raw.toString())));
    try {
      await once(socket, 'open');
      socket.send(JSON.stringify({ type: 'start', dictationId: 'live', format: 'audio/pcm;rate=16000', options: { provider: 'native-streaming' } }));
      await vi.waitFor(() => expect(frames.some(frame => frame.type === 'ack')).toBe(true));
      socket.send(JSON.stringify({ type: 'chunk', dictationId: 'live', seq: 0, audio: 'AQACAA==' }));
      await vi.waitFor(() => expect(frames.some(frame => frame.ackSeq === 0)).toBe(true));
      if (expire) {
        const log = vi.spyOn(console, 'info');
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        const stopping = runtime.stop();
        vi.advanceTimersByTime(4999);
        expect(log).not.toHaveBeenCalledWith('[Dictation] event=replay_shutdown_timeout');
        vi.advanceTimersByTime(1);
        await stopping;
        expect(log).toHaveBeenCalledWith('[Dictation] event=replay_shutdown_timeout');
        vi.useRealTimers();
      }
      await runtime.stop();
      const wav = await readFile(join(dir, 'och-replay-0.wav'));
      expect(wav.toString('ascii', 44, 76)).toBe(frames.find(frame => frame.type === 'trace').trace_id);
      expect(wav.subarray(92).toString('base64')).toBe('AQACAA==');
    } finally {
      vi.useRealTimers();
      socket.terminate();
      await runtime.stop();
      server.close();
      upstream.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  test.runIf(process.platform === 'linux')('rotates only nonempty private WAVs across restart, including interrupted and overlapping native captures', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'och-replay-'));
    const log = vi.spyOn(dictationEvents, 'publish').mockImplementation(() => {});
    const upstream = await fixture(socket => socket.on('message', (raw, binary) => {
      if (binary) return;
      if (JSON.parse(raw.toString()).type === 'start') socket.send('{"type":"ready"}');
      else socket.send('{"type":"done","text":"sensitive"}');
    }));
    const trace = n => n.toString(16).padStart(32, '0');
    async function record(n, Session = NativeStreamingTranscriptionSession, finish = false) {
      const session = new Session({ baseURL: upstream.baseURL, model: 'auto', traceId: trace(n) });
      try {
        await session.connect();
        if (n) {
          session.appendPcm16(Buffer.from([n, 0]));
          session.appendPcm16(Buffer.from([0, n]));
          if (finish) {
            const done = once(session, 'transcript');
            session.commit();
            await done;
          }
        }
      } finally { session.close(); }
    }
    const slot = n => join(dir, `och-replay-${n}.wav`);
    try {
      await record(9);
      vi.stubEnv('OCH_DICTATION_REPLAY_DIR', dir);
      await record(0);
      await record(1, NativeStreamingTranscriptionSession, true);
      await vi.waitFor(() => expect(log).toHaveBeenCalledWith(expect.stringContaining('event=replay_saved slot=0')));
      expect(await readdir(dir)).toEqual(['och-replay-0.wav']);
      expect((await readFile(slot(0))).toString('ascii', 44, 76)).toBe(trace(1));
      await Promise.all([record(2), record(3)]);
      await vi.waitFor(() => expect(log).toHaveBeenCalledWith(expect.stringContaining('event=replay_saved slot=2')));
      vi.resetModules();
      const fresh = await import('./native-streaming-session.js');
      await writeFile(join(dir, '.och-replay.tmp'), 'interrupted', { mode: 0o600 });
      await fresh.cleanInterruptedReplay();
      expect(await readdir(dir)).toHaveLength(3);
      for (let n = 4; n <= 51; n++) {
        await record(n, fresh.NativeStreamingTranscriptionSession);
        await fresh.waitForNativeReplays();
        expect(log).toHaveBeenCalledWith(`[Dictation] trace_id=${trace(n)} event=replay_saved slot=${(n - 1) % 50}`);
      }
      expect(await readdir(dir)).toHaveLength(50);
      const ids = [];
      for (let index = 0; index < 50; index++) {
        const wav = await readFile(slot(index));
        expect((await stat(slot(index))).mode & 0o777).toBe(0o600);
        expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
        expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
        expect(wav.readUInt16LE(22)).toBe(1);
        expect(wav.readUInt32LE(24)).toBe(16000);
        expect(wav.readUInt16LE(34)).toBe(16);
        const id = wav[92];
        ids.push(id);
        expect(wav.toString('ascii', 44, 76)).toBe(trace(id));
        expect(wav.readUInt32LE(88)).toBe(4);
        expect([...wav.subarray(92)]).toEqual([id, 0, 0, id]);
      }
      expect(ids.sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, i) => i + 2));
      expect(JSON.stringify(log.mock.calls)).not.toContain('sensitive');
      // Separate module instances have independent queues, as during restart.
      await Promise.all([record(52), record(53, fresh.NativeStreamingTranscriptionSession)]);
      await vi.waitFor(() => expect(log.mock.calls.filter(([line]) => line.includes('event=replay_saved'))).toHaveLength(53));
      const after = await Promise.all([0, 1, 2].map(async n => (await readFile(slot(n))).toString('ascii', 44, 76)));
      expect(after.sort()).toEqual([51, 52, 53].map(trace));
      const target = join(dir, 'untouched');
      await writeFile(target, 'private');
      await rm(slot(1));
      await symlink(target, slot(1));
      await record(5);
      await vi.waitFor(() => expect(log).toHaveBeenCalledWith(`[Dictation] trace_id=${trace(5)} event=replay_failed`));
      expect(await readFile(target, 'utf8')).toBe('private');
      await rm(slot(1));
      await symlink(dir, join(dir, 'link'));
      vi.stubEnv('OCH_DICTATION_REPLAY_DIR', join(dir, 'link'));
      await record(6);
      await vi.waitFor(() => expect(log).toHaveBeenCalledWith(`[Dictation] trace_id=${trace(6)} event=replay_failed`));
      expect(await readdir(dir)).not.toContain('och-replay-1.wav');
    } finally { upstream.close(); await rm(dir, { recursive: true, force: true }); }
  });

  test('replaces cumulative revisions and waits for done, including window-final previews', async () => {
    const starts = [];
    const frames = [];
    const upstream = await fixture((socket, req) => {
      expect(req.url).toBe('/v1/stt/stream');
      expect(req.headers.authorization).toBe('Bearer test-stt-key');
      socket.on('message', (raw, binary) => {
        if (binary) { frames.push(Buffer.from(raw)); return; }
        const control = JSON.parse(raw.toString());
        if (control.type === 'start') {
          starts.push(control);
          socket.send(JSON.stringify({ type: 'ready' }));
        } else {
          for (const message of [
            { type: 'transcript', text: 'one wrong', revision: 1, final: false },
            { type: 'transcript', text: 'one two', revision: 3, final: true },
            { type: 'transcript', text: 'stale', revision: 2, final: false },
            { type: 'done', text: 'one two three' },
          ]) socket.send(JSON.stringify(message));
        }
      });
    });
    const events = [];
    let finish;
    const finished = new Promise((resolve) => { finish = resolve; });
    const manager = new DictationStreamManager({
      emit: (event) => { events.push(event); if (event.type === 'final') finish(); },
      createSttSession: async (_, traceId) => {
        const session = new NativeStreamingTranscriptionSession({ baseURL: upstream.baseURL, model: 'auto', apiKey: 'test-stt-key', traceId });
        await session.connect();
        return { session };
      },
      segmentMinSeconds: 0.001, segmentMaxSeconds: 0.002,
    });
    try {
      let trace;
      await manager.handleStart('test', 'audio/pcm;rate=16000', {}, id => { trace = id; });
      // Silence still reaches native streaming. Offline segmentation never runs.
      manager.handleChunk({ dictationId: 'test', seq: 0, audioBase64: Buffer.alloc(640).toString('base64') });
      manager.handleFinish('test', 0);
      await finished;
      expect(trace).toMatch(/^[a-f0-9]{32}$/);
      expect(starts[0]).toEqual({ type: 'start', trace_id: trace, sample_rate: 16000, channels: 1, format: 'pcm_s16le', model: 'auto', language: 'auto' });
      expect(frames).toHaveLength(1);
      expect(events.filter((e) => e.type === 'partial').map((e) => e.payload.text)).toEqual(['one wrong', 'one two', 'one two three']);
      expect(events.filter((e) => e.type === 'final').map((e) => e.payload.text)).toEqual(['one two three']);
    } finally { manager.cleanupAll(); upstream.close(); }
  });

  test('paces burst audio and sends end only after bounded queue drains', async () => {
    const times = [];
    let markEnd;
    const end = new Promise((resolve) => { markEnd = resolve; });
    const upstream = await fixture((socket) => socket.on('message', (raw, binary) => {
      if (binary) { times.push(performance.now()); return; }
      if (JSON.parse(raw.toString()).type === 'start') socket.send('{"type":"ready"}');
      else { socket.send('{"type":"done","text":"replayed"}'); markEnd(); }
    }));
    const session = new NativeStreamingTranscriptionSession({ baseURL: upstream.baseURL, model: 'auto' });
    session.on('error', () => {});
    try {
      await session.connect();
      for (let i = 0; i < 4; i++) session.appendPcm16(Buffer.alloc(1600));
      session.commit();
      await end;
      expect(times).toHaveLength(4);
      expect(times[3] - times[0]).toBeGreaterThanOrEqual(130);
    } finally { session.close(); upstream.close(); }
  });

  test('propagates busy and unsupported language without English fallback', async () => {
    for (const [status, error] of [[429, 'STT not ready or busy'], [undefined, 'Detected unsupported language: fr']]) {
      const upstream = await fixture((socket) => socket.on('message', () => socket.send(JSON.stringify({ type: 'error', status, error }))));
      const session = new NativeStreamingTranscriptionSession({ baseURL: upstream.baseURL, model: 'auto', language: 'auto' });
      try {
        let failure;
        try { await session.connect(); } catch (e) { failure = e; }
        expect(failure.message).toBe(error);
        expect(failure.retryable).toBe(status === 429);
      } finally { session.close(); upstream.close(); }
    }
  });

  test('enforces URL guard and enterprise boundary before opening a socket', async () => {
    const previous = process.env.OPENCHAMBER_ENTERPRISE_MODE;
    process.env.OPENCHAMBER_ENTERPRISE_MODE = '1';
    try {
      await expect(new NativeStreamingTranscriptionSession({ baseURL: 'https://example.com/v1', model: 'auto' }).connect()).rejects.toThrow('enterprise mode');
      await expect(new NativeStreamingTranscriptionSession({ baseURL: 'http://user:password@localhost/v1', model: 'auto' }).connect()).rejects.toThrow('credentials');
    } finally {
      if (previous === undefined) delete process.env.OPENCHAMBER_ENTERPRISE_MODE;
      else process.env.OPENCHAMBER_ENTERPRISE_MODE = previous;
    }
  });

  test('rejects an unbounded replay queue and stops sending after cancellation', async () => {
    let count = 0;
    const { promise: closed, resolve: markClosed } = Promise.withResolvers();
    const upstream = await fixture((socket) => {
      socket.on('close', markClosed);
      socket.on('message', (raw, binary) => {
        if (binary) count++;
        else if (JSON.parse(raw.toString()).type === 'start') socket.send('{"type":"ready"}');
      });
    });
    const session = new NativeStreamingTranscriptionSession({ baseURL: upstream.baseURL, model: 'auto' });
    try {
      await session.connect();
      for (let i = 0; i < 25; i++) session.appendPcm16(Buffer.alloc(32000));
      expect(() => session.appendPcm16(Buffer.alloc(32000))).toThrow('backlog');
      session.close();
      await closed;
      expect(count).toBe(1);
    } finally { session.close(); upstream.close(); }
  });

  test('cancellation while upstream prepares suppresses late ack and releases the session', async () => {
    let release;
    let opened;
    let markClosed;
    const closed = new Promise((resolve) => { markClosed = resolve; });
    const waiting = new Promise((resolve) => { opened = resolve; });
    const upstream = await fixture((socket, req) => {
      expect(req.headers.authorization).toBeUndefined();
      socket.on('close', markClosed);
      socket.on('message', () => { release = () => socket.send('{"type":"ready"}'); opened(); });
    });
    const events = [];
    const manager = new DictationStreamManager({
      emit: (event) => events.push(event),
      createSttSession: async () => {
        const session = new NativeStreamingTranscriptionSession({ baseURL: upstream.baseURL, model: 'auto' });
        await session.connect();
        return { session };
      },
    });
    try {
      const start = manager.handleStart('cancelled', 'audio/pcm;rate=16000');
      await waiting;
      manager.handleCancel('cancelled');
      release();
      await start;
      expect(events).toEqual([]);
      expect(manager.streams.size).toBe(0);
      await closed;
    } finally { manager.cleanupAll(); upstream.close(); }
  });
});
