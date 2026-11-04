/**
 * Small, non-React state machine for dictation streaming.
 *
 * Responsibilities:
 * - Maintain an ordered buffer of base64 PCM segments
 * - Start/restart a dictation stream (dictationId)
 * - Send missing segments (seq) when connected
 * - Finish/cancel the stream
 *
 * Segments are retained until the dictation completes, which enables replay
 * after a connection drop (`resetStreamForReplay()` + `finish()`).
 */

import type { DictationClient, DictationStartOptions } from './dictation-client';

const MAX_CHUNKS_PER_FLUSH_TURN = 128;

const PCM_DICTATION_FORMAT = 'audio/pcm;rate=16000;bits=16';

const waitForNextFlushTurn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

type StreamClient = Pick<DictationClient,
    'isConnected' | 'startDictationStream' | 'sendDictationStreamChunk' |
    'finishDictationStream' | 'cancelDictationStream' | 'subscribeConnectionStatus'>;

const createDictationIdDefault = (): string => {
    const rand = Math.random().toString(36).slice(2, 10);
    return `dic_${Date.now().toString(16)}${rand}`;
};

export interface DictationFinishResult {
    dictationId: string;
    text: string;
}

export class DictationStreamSender {
    private readonly client: StreamClient;
    private readonly format: string;
    private readonly createDictationId: () => string;
    private getStartOptions: () => DictationStartOptions;

    private dictationId: string | null = null;
    private sendSeq = 0;
    private segments: string[] = [];
    private streamReady = false;
    private flushTimer: ReturnType<typeof setTimeout> | null = null;
    private drainWaiters: Array<() => void> = [];

    private startGeneration = 0;
    private startPromise: Promise<void> | null = null;
    private startOptions: DictationStartOptions | null = null;
    private failure: Error | null = null;
    private nextSendAt = 0;
    private startedAt = 0;

    constructor(params: {
        client: StreamClient;
        getStartOptions: () => DictationStartOptions;
        format?: string;
        createDictationId?: () => string;
    }) {
        this.client = params.client;
        this.format = params.format ?? PCM_DICTATION_FORMAT;
        this.getStartOptions = params.getStartOptions;
        this.createDictationId = params.createDictationId ?? createDictationIdDefault;
    }

    getDictationId(): string | null {
        return this.dictationId;
    }

    getFinalSeq(): number {
        return this.segments.length - 1;
    }

    hasSegments(): boolean {
        return this.segments.length > 0;
    }

    clearAll(): void {
        this.clearScheduledFlush();
        this.dictationId = null;
        this.sendSeq = 0;
        this.segments = [];
        this.startOptions = null;
        this.failure = null;
        this.streamReady = false;
        this.nextSendAt = 0;
        this.startPromise = null;
        this.startGeneration += 1;
        this.resolveDrainWaiters();
    }

    resetStreamForReplay(): void {
        this.clearScheduledFlush();
        this.failure = null;
        this.nextSendAt = 0;
        this.dictationId = null;
        this.sendSeq = 0;
        this.streamReady = false;
        this.startPromise = null;
        this.startGeneration += 1;
        this.resolveDrainWaiters();
    }

    enqueueSegment(base64Pcm: string): void {
        this.segments.push(base64Pcm);

        if (this.failure) return;

        if (!this.client.isConnected) {
            return;
        }

        if (!this.dictationId) {
            if (!this.startPromise) {
                void this.restartStream().catch(() => {
                    // Start failures surface through finish(); segments are retained.
                });
            }
            return;
        }

        this.flush();
    }

    flush(): number {
        const dictationId = this.dictationId;
        if (this.failure || !this.client.isConnected || !dictationId || !this.streamReady) {
            return 0;
        }

        const paced = this.startOptions?.provider === 'native-streaming';
        if (paced && Date.now() - this.startedAt > 210000) {
            this.fail(new Error('Native dictation upload exceeded its time limit; audio is retained'));
            return 0;
        }

        let sent = 0;
        while (this.sendSeq < this.segments.length && sent < MAX_CHUNKS_PER_FLUSH_TURN) {
            if (paced && Date.now() < this.nextSendAt) break;
            const seq = this.sendSeq;
            const audio = this.segments[seq];
            if (!this.client.sendDictationStreamChunk(dictationId, seq, audio)) {
                this.fail(new Error('Failed to flush dictation stream'));
                return sent;
            }
            this.sendSeq = seq + 1;
            sent += 1;
            if (paced) {
                // Base64 length minus padding gives the exact PCM byte count.
                const bytes = audio.length * 3 / 4 - (audio.endsWith('==') ? 2 : audio.endsWith('=') ? 1 : 0);
                this.nextSendAt = Date.now() + bytes / 32;
                break;
            }
        }
        if (this.hasPendingSegments()) {
            this.scheduleFlush();
        } else {
            this.resolveDrainWaiters();
        }
        return sent;
    }

    async restartStream(): Promise<void> {
        if (this.startPromise) {
            return this.startPromise;
        }
        this.startGeneration += 1;
        const generation = this.startGeneration;

        const dictationId = this.createDictationId();
        this.dictationId = dictationId;
        this.sendSeq = 0;
        this.streamReady = false;
        this.failure = null;
        this.nextSendAt = 0;
        this.startedAt = Date.now();
        this.startOptions ??= this.getStartOptions();

        const start = (async () => {
            await this.client.startDictationStream(dictationId, this.format, this.startOptions!);
            if (this.startGeneration !== generation) {
                this.client.cancelDictationStream(dictationId);
                return;
            }
            if (this.dictationId !== dictationId) {
                return;
            }
            this.streamReady = true;
            this.flush();
        })()
            .catch((error) => {
                // Keep segments for retry, but clear the stream so finish can error cleanly.
                if (this.startGeneration === generation && this.dictationId === dictationId) {
                    this.dictationId = null;
                    this.streamReady = false;
                    this.failure = error instanceof Error ? error : new Error(String(error));
                }
                throw error;
            })
            .finally(() => {
                if (this.startPromise === start) {
                    this.startPromise = null;
                }
            });

        this.startPromise = start;
        await start;
    }

    async finish(finalSeq: number): Promise<DictationFinishResult> {
        if (this.failure) throw this.failure;
        if (!this.dictationId) {
            await this.restartStream();
        }
        if (this.startPromise) {
            await this.startPromise;
        }

        const dictationId = this.dictationId;
        if (!dictationId || !this.streamReady) {
            throw new Error('Failed to start dictation stream');
        }

        this.flush();
        await this.waitForFlushDrain();
        if (this.dictationId !== dictationId) {
            throw new Error('Dictation stream changed before finalization');
        }
        const result = await this.client.finishDictationStream(dictationId, finalSeq);
        return { dictationId, text: result.text };
    }

    cancel(): void {
        const dictationId = this.dictationId;
        if (this.client.isConnected && dictationId) {
            this.client.cancelDictationStream(dictationId);
        }
        this.resetStreamForReplay();
    }

    fail(error: Error): void {
        this.failure = error;
        this.streamReady = false;
        this.clearScheduledFlush();
        this.resolveDrainWaiters();
    }

    private hasPendingSegments(): boolean {
        return this.sendSeq < this.segments.length;
    }

    private scheduleFlush(): void {
        if (this.flushTimer) {
            return;
        }
        this.flushTimer = setTimeout(() => {
            this.flushTimer = null;
            this.flush();
        }, Math.max(10, this.nextSendAt - Date.now()));
    }

    private clearScheduledFlush(): void {
        if (!this.flushTimer) {
            return;
        }
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
    }

    private async waitForFlushDrain(): Promise<void> {
        const unsubscribe = this.client.subscribeConnectionStatus((connected) => {
            if (!connected) this.resolveDrainWaiters();
        });
        try {
            while (this.hasPendingSegments()) {
                if (this.failure) throw this.failure;
                if (!this.client.isConnected || !this.dictationId || !this.streamReady) {
                    throw new Error('Failed to flush dictation stream');
                }
                await new Promise<void>((resolve) => {
                    this.drainWaiters.push(resolve);
                });
                await waitForNextFlushTurn();
            }
        } finally {
            unsubscribe();
        }
    }

    private resolveDrainWaiters(): void {
        const waiters = this.drainWaiters;
        this.drainWaiters = [];
        for (const resolve of waiters) {
            resolve();
        }
    }
}
