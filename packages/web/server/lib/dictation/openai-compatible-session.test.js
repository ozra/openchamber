import { describe, expect, it } from 'bun:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { OpenAICompatibleTranscriptionSession } from './openai-compatible-session.js';

describe('OpenAI-compatible segment queue', () => {
  it('serializes committed segments against a single-flight endpoint', async () => {
    let active = 0;
    let maximum = 0;
    let requests = 0;
    const server = createServer(async (req, res) => {
      active++;
      maximum = Math.max(maximum, active);
      const index = ++requests;
      for await (const chunk of req) void chunk;
      await new Promise((resolve) => setTimeout(resolve, 15));
      active--;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ text: `segment ${index}` }));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const session = new OpenAICompatibleTranscriptionSession({
      baseURL: `http://127.0.0.1:${server.address().port}/v1`, model: 'whisper',
    });
    const transcripts = [];
    session.on('transcript', ({ transcript }) => transcripts.push(transcript));
    try {
      await session.connect();
      for (let i = 0; i < 5; i++) {
        session.appendPcm16(Buffer.alloc(320));
        session.commit();
      }
      await session.transcriptionQueue;
      expect(maximum).toBe(1);
      expect(requests).toBe(5);
      expect(transcripts).toEqual(['segment 1', 'segment 2', 'segment 3', 'segment 4', 'segment 5']);
      session.appendPcm16(Buffer.alloc(320));
      session.commit();
      session.close();
      await session.transcriptionQueue;
      expect(requests).toBe(5);
    } finally {
      session.close();
      server.closeAllConnections();
      server.close();
    }
  });

  it('drops queued work and late transcripts after closing an active session', async () => {
    let respond = () => {};
    let markStarted = () => {};
    const started = new Promise((resolve) => { markStarted = resolve; });
    let requests = 0;
    const server = createServer(async (req, res) => {
      requests++;
      for await (const chunk of req) void chunk;
      respond = () => {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ text: 'late text' }));
      };
      markStarted();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const session = new OpenAICompatibleTranscriptionSession({
      baseURL: `http://127.0.0.1:${server.address().port}/v1`, model: 'whisper',
    });
    const transcripts = [];
    session.on('transcript', (event) => transcripts.push(event));
    try {
      await session.connect();
      session.appendPcm16(Buffer.alloc(320));
      session.commit();
      await started;
      session.appendPcm16(Buffer.alloc(320));
      session.commit();
      session.close();
      respond();
      await session.transcriptionQueue;
      expect(requests).toBe(1);
      expect(transcripts).toEqual([]);
    } finally {
      session.close();
      server.closeAllConnections();
      server.close();
    }
  });
});
