import { describe, expect, test } from 'vitest';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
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
      createSttSession: async () => {
        const session = new NativeStreamingTranscriptionSession({ baseURL: upstream.baseURL, model: 'auto', apiKey: 'test-stt-key' });
        await session.connect();
        return { session };
      },
      segmentMinSeconds: 0.001, segmentMaxSeconds: 0.002,
    });
    try {
      await manager.handleStart('test', 'audio/pcm;rate=16000');
      // Silence still reaches native streaming. Offline segmentation never runs.
      manager.handleChunk({ dictationId: 'test', seq: 0, audioBase64: Buffer.alloc(640).toString('base64') });
      manager.handleFinish('test', 0);
      await finished;
      expect(starts[0]).toEqual({ type: 'start', sample_rate: 16000, channels: 1, format: 'pcm_s16le', model: 'auto', language: 'auto' });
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
