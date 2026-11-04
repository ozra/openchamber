import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import { z } from 'zod';
import { normalizeCustomOpenAIBaseURL } from '../tts/base-url.js';

const messageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('transcript'), text: z.string(), revision: z.number().int().nonnegative() }),
  z.object({ type: z.literal('done'), text: z.string() }),
  z.object({ type: z.literal('error'), error: z.string(), status: z.number().optional() }),
]);

/** Native PCM streaming protocol. Cumulative text replaces one logical segment.
 * Backend window-final events are previews; only `done` finalizes dictation.
 */
export class NativeStreamingTranscriptionSession extends EventEmitter {
  constructor(config) {
    super();
    this.config = config;
    this.requiredSampleRate = 16000;
    this.transport = 'continuous';
    this.revision = -1;
    this.socket = null;
    this.closed = false;
    this.ended = false;
    this.done = false;
    this.bytes = 0;
    this.queue = [];
    this.queuedBytes = 0;
    this.sendTimer = null;
    this.failure = null;
  }

  async connect() {
    const normalized = normalizeCustomOpenAIBaseURL(this.config.baseURL);
    if (normalized.error || !normalized.value) {
      throw new Error(normalized.error || 'Custom STT server URL is not configured');
    }
    if (!this.config.model) throw new Error('STT model is not configured');
    const url = new URL(`${normalized.value}/stt/stream`);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url, {
      followRedirects: false,
      handshakeTimeout: 10000,
      maxPayload: 1024 * 1024,
      headers: this.config.apiKey ? { Authorization: `Bearer ${this.config.apiKey}` } : {},
    });
    this.socket = socket;
    await new Promise((resolve, reject) => {
      let ready = false;
      const timeout = setTimeout(() => fail(new Error('Native STT start timed out')), 15000);
      const fail = (error) => {
        if (this.closed || this.done) return;
        clearTimeout(timeout);
        this.failure = error;
        if (!ready) reject(error);
        else if (this.listenerCount('error') > 0) this.emit('error', error);
        this.close();
      };
      socket.on('open', () => {
        socket.send(JSON.stringify({
          type: 'start', sample_rate: 16000, channels: 1, format: 'pcm_s16le',
          model: this.config.model, language: this.config.language || 'auto',
        }));
      });
      socket.on('message', (raw, isBinary) => {
        if (this.closed || this.done) return;
        let message;
        try {
          message = messageSchema.parse(JSON.parse(raw.toString()));
          if (isBinary) throw new Error('Expected JSON');
        } catch {
          fail(new Error('Invalid native STT response'));
          return;
        }
        if (message.type === 'error') {
          const error = new Error(message.error);
          error.retryable = message.status === 429;
          error.reasonCode = message.status === 429 ? 'stt_busy' : 'stt_rejected';
          fail(error);
        } else if (message.type === 'ready') {
          if (ready) return;
          ready = true;
          clearTimeout(timeout);
          resolve();
        } else if (!ready) {
          fail(new Error('Native STT sent text before ready'));
        } else if (message.type === 'transcript') {
          if (message.revision <= this.revision) return;
          this.revision = message.revision;
          this.emit('transcript', { segmentId: 'continuous', transcript: message.text, isFinal: false });
        } else if (message.type === 'done') {
          if (!this.ended) {
            fail(new Error('Native STT ended before recording was finished'));
            return;
          }
          this.done = true;
          this.emit('transcript', { segmentId: 'continuous', transcript: message.text, isFinal: true });
        }
      });
      socket.on('error', () => fail(new Error('Native STT connection failed')));
      socket.on('close', () => fail(new Error('Native STT connection closed before completion')));
    });
    if (this.failure) throw this.failure;
  }

  appendPcm16(chunk) {
    if (this.closed || this.ended || this.socket?.readyState !== WebSocket.OPEN) {
      throw new Error('Native STT session is not recording');
    }
    if (chunk.length > 32000 || chunk.length % 2) throw new Error('Native STT expects at most 1 second PCM frames');
    this.bytes += chunk.length;
    if (this.bytes > 180 * 32000) throw new Error('Native STT recording limit is 180 seconds');
    if (this.queuedBytes + chunk.length + this.socket.bufferedAmount > 24 * 32000) throw new Error('Native STT upload backlog exceeded');
    this.queue.push(chunk);
    this.queuedBytes += chunk.length;
    this.pump();
  }

  pump() {
    if (this.closed || this.sendTimer) return;
    const chunk = this.queue.shift();
    if (!chunk) {
      if (this.ended) this.socket.send(JSON.stringify({ type: 'end' }));
      return;
    }
    this.queuedBytes -= chunk.length;
    this.socket.send(chunk);
    this.sendTimer = setTimeout(() => {
      this.sendTimer = null;
      this.pump();
    }, chunk.length / 32);
  }

  commit() {
    if (this.closed || this.ended) throw new Error('Native STT session cannot finish');
    this.ended = true;
    this.emit('committed', { segmentId: 'continuous' });
    this.pump();
  }

  close() {
    this.closed = true;
    clearTimeout(this.sendTimer);
    this.sendTimer = null;
    this.queue = [];
    this.queuedBytes = 0;
    this.socket?.close();
  }
}
