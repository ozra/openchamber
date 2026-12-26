import { dictationEvents } from './diagnostics.js';
import { EventEmitter } from 'node:events';
import { randomBytes } from 'node:crypto';
import { DICTATION_HISTORY_LIMIT, replayDirectory } from './private-directory.js';
import { constants } from 'node:fs';
import { open, rename, unlink } from 'node:fs/promises';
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

export async function cleanInterruptedReplay() {
  const directory = process.env.OCH_DICTATION_REPLAY_DIR;
  if (!directory) return;
  try {
    const dir = await replayDirectory(directory);
    await dir.close();
  } catch {
    console.info('[Dictation] event=replay_unavailable');
  }
}

const HEADER_BYTES = 92;
function waveHeader(traceId: string, size: number, sequence: number) {
  const header = Buffer.alloc(HEADER_BYTES);
  header.write('RIFF');
  header.writeUInt32LE(size + HEADER_BYTES - 8, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(BYTES_PER_SECOND, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('ochT', 36);
  header.writeUInt32LE(40, 40);
  header.write(traceId, 44, 32, 'ascii');
  header.writeBigUInt64LE(BigInt(sequence), 76);
  header.write('data', 84);
  header.writeUInt32LE(size, 88);
  return header;
}

async function slotSequence(path: string) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    .catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
  if (!file) return 0;
  try {
    const header = Buffer.alloc(HEADER_BYTES);
    const stat = await file.stat();
    if (!stat.isFile() || stat.nlink !== 1 || stat.uid !== process.getuid?.() || (stat.mode & 0o777) !== 0o600
      || (await file.read(header)).bytesRead !== HEADER_BYTES || header.toString('ascii', 36, 40) !== 'ochT') {
      throw new Error('Invalid replay slot');
    }
    return Number(header.readBigUInt64LE(76));
  } finally {
    await file.close();
  }
}

interface Replay {
  directory: string;
  traceId: string;
  order: number;
  pcm: Buffer;
  size: number;
}

let order = 0;
async function saveReplay({ directory, traceId, pcm, size, order }: Replay) {
  const dir = await replayDirectory(directory);
  const root = `/proc/self/fd/${dir.fd}`;
  const temp = `${root}/.och-replay.tmp`;
  try {
    const paths = Array.from({ length: DICTATION_HISTORY_LIMIT }, (_, slot) => `${root}/och-replay-${slot}.wav`);
    const sequence = [];
    for (const path of paths) sequence.push(await slotSequence(path));
    const earliest = Math.min(...sequence);
    if (earliest >= order) return;
    const oldest = sequence.indexOf(earliest);
    const destination = paths[oldest];
    if (!destination) throw new Error('Invalid replay slot');
    const file = await open(temp, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try {
      try {
        await file.writeFile(waveHeader(traceId, size, order));
        await file.writeFile(pcm.subarray(0, size));
      } finally {
        await file.close();
      }
      await rename(temp, destination);
      dictationEvents.publish(`[Dictation] trace_id=${traceId} event=replay_saved slot=${oldest}`);
    } catch (error) {
      await unlink(temp).catch(() => undefined);
      throw error;
    }
  } finally {
    await dir.close();
  }
}

const captures = new Set<Replay>();
const pending: Replay[] = [];
let writing: Promise<void> | undefined;
async function drainReplays() {
  while (pending.length) {
    const replay = pending.shift();
    if (!replay) break;
    try {
      await saveReplay(replay);
    } catch {
      dictationEvents.publish(`[Dictation] trace_id=${replay.traceId} event=replay_failed`);
    }
  }
  writing = undefined;
}

export async function waitForNativeReplays() {
  if (!writing) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      writing,
      new Promise<void>(resolve => {
        timer = setTimeout(() => {
          console.info('[Dictation] event=replay_shutdown_timeout');
          resolve();
        }, 5000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export interface NativeStreamingSessionConfig {
  traceId?: string | undefined;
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
  private readonly traceId: string;
  private replay: Replay | undefined;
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
    this.traceId = z.string().regex(/^[a-f0-9]{32}$/).safeParse(config.traceId).data ?? randomBytes(16).toString('hex');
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
        dictationEvents.publish(`[Dictation] trace_id=${this.traceId} event=native_open`);
        socket.send(JSON.stringify({
          trace_id: this.traceId,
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
          dictationEvents.publish(`[Dictation] trace_id=${this.traceId} event=native_ready`);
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
          dictationEvents.publish(`[Dictation] trace_id=${this.traceId} event=native_done`);
          this.emit('transcript', { segmentId: 'continuous', transcript: message.text, isFinal: true });
        }
      });
      socket.on('error', () => fail(new Error('Native STT connection failed')));
      socket.on('close', (code) => {
        dictationEvents.publish(`[Dictation] trace_id=${this.traceId} event=native_close code=${code}`);
        fail(new Error('Native STT connection closed before completion'));
      });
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
    const directory = process.env.OCH_DICTATION_REPLAY_DIR;
    if (directory && chunk.length) {
      if (!this.replay) {
        const oldest = captures.values().next().value;
        if (captures.size >= 3 && oldest) {
          captures.delete(oldest);
          oldest.pcm = Buffer.alloc(0);
        }
        order = Math.max(order + 1, Math.floor((performance.timeOrigin + performance.now()) * 1000));
        this.replay = { directory, traceId: this.traceId, order, pcm: Buffer.alloc(MAX_RECORDING_BYTES), size: 0 };
        captures.add(this.replay);
      }
      if (captures.has(this.replay)) this.replay.size += chunk.copy(this.replay.pcm, this.replay.size);
    }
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
    if (this.replay && captures.delete(this.replay)) {
      pending.push(this.replay);
      pending.sort((a, b) => a.order - b.order);
      if (pending.length > 3) pending.shift();
      writing ??= drainReplays();
    }
    this.replay = undefined;
    this.closed = true;
    if (this.sendTimer) clearTimeout(this.sendTimer);
    this.sendTimer = null;
    this.queue = [];
    this.queuedBytes = 0;
    this.socket?.close();
  }
}
