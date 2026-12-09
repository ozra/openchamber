import { EventEmitter } from 'node:events';
import { WebSocket } from 'ws';
import { z } from 'zod';
import { normalizeCustomOpenAIBaseURL } from '../tts/base-url.js';

const messageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('transcript'), text: z.string(), revision: z.number().int().nonnegative() }),
  z.object({ type: z.literal('done'), text: z.string() }),
  z.object({ type: z.literal('error'), error: z.string(), status: z.number().optional() }),
]);
const nonEmptyString = z.string().min(1);

const SAMPLE_RATE = 16000;
const BYTES_PER_SECOND = SAMPLE_RATE * 2;
const MAX_FRAME_BYTES = BYTES_PER_SECOND;
const MAX_RECORDING_BYTES = 180 * BYTES_PER_SECOND;
const MAX_BACKLOG_BYTES = 24 * BYTES_PER_SECOND;

export interface NativeStreamingSessionConfig {
  baseURL: unknown;
  model: unknown;
  apiKey?: unknown;
  language?: unknown;
}

export interface NativeStreamingSessionEvents {
  committed: [payload: { segmentId: string }];
  transcript: [payload: { segmentId: string; transcript: string; isFinal: boolean }];
  error: [error: Error];
}

type NativeSttError = Error & { retryable?: boolean; reasonCode?: string };

export class NativeStreamingTranscriptionSession extends EventEmitter<NativeStreamingSessionEvents> {
  readonly config: NativeStreamingSessionConfig;
  readonly requiredSampleRate = SAMPLE_RATE;
  readonly transport = 'continuous' as const;
  private revision = -1;
  private socket: WebSocket | null = null;
  private closed = false;
  private ended = false;
  private done = false;
  private bytes = 0;
  private queue: Buffer[] = [];
  private queuedBytes = 0;
  private sendTimer: ReturnType<typeof setTimeout> | null = null;
  private failure: Error | null = null;

  constructor(config: NativeStreamingSessionConfig) {
    super();
    this.config = config;
  }

  async connect(): Promise<void> {
    const normalized = normalizeCustomOpenAIBaseURL(this.config.baseURL);
    if (normalized.error || !normalized.value) {
      throw new Error(normalized.error || 'Custom STT server URL is not configured');
    }
    const parsedModel = nonEmptyString.safeParse(this.config.model);
    if (!parsedModel.success) {
      throw new Error('STT model is not configured');
    }
    const model = parsedModel.data;
    const language = nonEmptyString.safeParse(this.config.language).data ?? 'auto';
    const apiKey = nonEmptyString.safeParse(this.config.apiKey).data;
    const url = new URL(`${normalized.value}/stt/stream`);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url, {
      followRedirects: false,
      handshakeTimeout: 10000,
      maxPayload: 1024 * 1024,
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    });
    this.socket = socket;
    await new Promise<void>((resolve, reject) => {
      let ready = false;
      const fail = (error: Error) => {
        if (this.closed || this.done) return;
        clearTimeout(timeout);
        this.failure = error;
        if (!ready) reject(error);
        else if (this.listenerCount('error') > 0) this.emit('error', error);
        this.close();
      };
      const timeout = setTimeout(() => fail(new Error('Native STT start timed out')), 15000);
      socket.on('open', () => {
        socket.send(JSON.stringify({
          type: 'start', sample_rate: SAMPLE_RATE, channels: 1, format: 'pcm_s16le', model, language,
        }));
      });
      socket.on('message', (raw, isBinary) => {
        if (this.closed || this.done) return;
        let message: z.infer<typeof messageSchema>;
        try {
          if (isBinary) throw new Error('Expected JSON');
          message = messageSchema.parse(JSON.parse(raw.toString()));
        } catch {
          fail(new Error('Invalid native STT response'));
          return;
        }
        if (message.type === 'error') {
          const error: NativeSttError = new Error(message.error);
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
        } else {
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

  appendPcm16(chunk: Buffer): void {
    const socket = this.socket;
    if (this.closed || this.ended || !socket || socket.readyState !== WebSocket.OPEN) {
      throw new Error('Native STT session is not recording');
    }
    if (chunk.length > MAX_FRAME_BYTES || chunk.length % 2) throw new Error('Native STT expects at most 1 second PCM frames');
    this.bytes += chunk.length;
    if (this.bytes > MAX_RECORDING_BYTES) throw new Error('Native STT recording limit is 180 seconds');
    if (this.queuedBytes + chunk.length + socket.bufferedAmount > MAX_BACKLOG_BYTES) {
      throw new Error('Native STT upload backlog exceeded');
    }
    this.queue.push(chunk);
    this.queuedBytes += chunk.length;
    this.pump();
  }

  private pump(): void {
    const socket = this.socket;
    if (this.closed || this.sendTimer || !socket) return;
    const chunk = this.queue.shift();
    if (!chunk) {
      if (this.ended) socket.send(JSON.stringify({ type: 'end' }));
      return;
    }
    this.queuedBytes -= chunk.length;
    socket.send(chunk);
    this.sendTimer = setTimeout(() => {
      this.sendTimer = null;
      this.pump();
    }, chunk.length / (BYTES_PER_SECOND / 1000));
  }

  commit(): void {
    if (this.closed || this.ended) throw new Error('Native STT session cannot finish');
    this.ended = true;
    this.emit('committed', { segmentId: 'continuous' });
    this.pump();
  }

  clear(): void {}

  close(): void {
    this.closed = true;
    if (this.sendTimer) clearTimeout(this.sendTimer);
    this.sendTimer = null;
    this.queue = [];
    this.queuedBytes = 0;
    this.socket?.close();
  }
}
