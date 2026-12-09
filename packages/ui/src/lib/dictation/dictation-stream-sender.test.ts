import { describe, expect, test } from 'bun:test';

import type { DictationStartOptions } from './dictation-client';
import { DictationStreamSender } from './dictation-stream-sender';

/**
 * Stands in for the socket client. A real start opens the connection, so a
 * resume attempt flips the fake to connected, exactly like ensureConnected().
 */
class FakeClient {
    isConnected = true;
    runtimeGeneration = 0;
    ackSeq = -1;
    starts: Array<{ dictationId: string; format: string; options: DictationStartOptions }> = [];
    chunks: Array<{ dictationId: string; seq: number; audio: string }> = [];
    finishes: Array<{ dictationId: string; finalSeq: number }> = [];
    /** A finish the server never answered, as after a dropped socket. */
    pendingFinish: { dictationId: string; finalSeq: number } | null = null;
    resends = 0;
    /** A `final` the server sent with a resumed start. */
    completedFinal: string | null = null;
    events: string[] = [];
    /** Holds a start before it counts as connected, as a slow reconnect does. */
    beforeStart: (() => Promise<void>) | null = null;
    private chunkWaiters = new Map<number, () => void>();

    waitForChunks(count: number): Promise<void> {
        if (this.chunks.length >= count) return Promise.resolve();
        return new Promise((resolve) => this.chunkWaiters.set(count, resolve));
    }

    async startDictationStream(
        dictationId: string,
        format: string,
        options: DictationStartOptions,
    ): Promise<{ ackSeq: number }> {
        this.starts.push({ dictationId, format, options });
        this.events.push('start');
        if (this.beforeStart) {
            await this.beforeStart();
        }
        this.isConnected = true;
        return { ackSeq: this.ackSeq };
    }

    sendDictationStreamChunk(dictationId: string, seq: number, audio: string): boolean {
        if (!this.isConnected) {
            return false;
        }
        this.chunks.push({ dictationId, seq, audio });
        this.events.push(`chunk:${seq}`);
        this.chunkWaiters.get(this.chunks.length)?.();
        return true;
    }

    async finishDictationStream(dictationId: string, finalSeq: number): Promise<{ text: string }> {
        this.finishes.push({ dictationId, finalSeq });
        this.events.push('finish');
        return { text: '' };
    }

    hasPendingFinish(dictationId: string): boolean {
        return this.pendingFinish?.dictationId === dictationId;
    }

    resendPendingFinish(dictationId: string): boolean {
        if (!this.isConnected || this.pendingFinish?.dictationId !== dictationId) {
            return false;
        }
        this.pendingFinish = null;
        this.resends += 1;
        this.events.push('resend-finish');
        return true;
    }

    takeCompletedFinal(): string | null {
        const text = this.completedFinal;
        this.completedFinal = null;
        return text;
    }

    cancelDictationStream(): void {}

    isStreamActive(): boolean {
        return true;
    }
}

describe('DictationStreamSender resume', () => {
    test('resumes at the server ack and replays only the missing segments', async () => {
        const client = new FakeClient();
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local', localModel: 'parakeet' }),
            createDictationId: () => 'dic_fixed',
        });

        await sender.restartStream();
        sender.enqueueSegment('a');
        sender.enqueueSegment('b');
        sender.enqueueSegment('c');
        await client.waitForChunks(3);
        expect(client.chunks.map((chunk) => chunk.seq)).toEqual([0, 1, 2]);
        // The socket drops while the server already holds seq 0 to 2.
        client.isConnected = false;
        client.ackSeq = 2;
        sender.enqueueSegment('d');
        sender.enqueueSegment('e');

        await client.waitForChunks(5);

        expect(client.chunks.map((chunk) => chunk.seq)).toEqual([0, 1, 2, 3, 4]);
        expect(client.chunks.map((chunk) => chunk.audio)).toEqual(['a', 'b', 'c', 'd', 'e']);
        // Segments 1 and 2 are not sent a second time.
        expect(client.chunks.filter((chunk) => chunk.seq <= 2).length).toBe(3);
        // The resume reuses the dictation id instead of starting over.
        expect(client.starts.length).toBe(2);
        expect(client.starts[1].dictationId).toBe('dic_fixed');
        expect(client.starts[0].dictationId).toBe('dic_fixed');
    });

    test('starts one resume per outage, not one per segment', async () => {
        const client = new FakeClient();
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local' }),
            createDictationId: () => 'dic_fixed',
        });

        await sender.restartStream();
        sender.enqueueSegment('a');
        await client.waitForChunks(1);

        // The socket drops and the resume is still waiting for the reconnect
        // while the next two segments arrive.
        client.isConnected = false;
        client.ackSeq = 0;
        let releaseStart: () => void = () => {};
        client.beforeStart = () =>
            new Promise<void>((resolve) => {
                releaseStart = resolve;
            });

        sender.enqueueSegment('b');
        sender.enqueueSegment('c');
        // The initial start and exactly one resume, although two segments came
        // in during the outage.
        expect(client.starts.length).toBe(2);

        releaseStart();
        await client.waitForChunks(3);
        expect(client.starts.length).toBe(2);
        expect(client.chunks.map((chunk) => chunk.seq)).toEqual([0, 1, 2]);
    });

    test('replays from zero when the server no longer knows the stream', async () => {
        const client = new FakeClient();
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local' }),
            createDictationId: () => 'dic_fixed',
        });

        await sender.restartStream();
        sender.enqueueSegment('a');
        await client.waitForChunks(1);

        client.isConnected = false;
        client.ackSeq = -1;
        sender.enqueueSegment('b');

        await client.waitForChunks(3);
        // A fresh stream on the server: everything is replayed from seq 0.
        expect(client.chunks.map((chunk) => chunk.seq)).toEqual([0, 0, 1]);
        expect(client.chunks.map((chunk) => chunk.audio)).toEqual(['a', 'a', 'b']);
        expect(client.starts[1].dictationId).toBe('dic_fixed');
    });
});

describe('DictationStreamSender after the server released the stream', () => {
    const released = async () => {
        const client = new FakeClient();
        let ids = 0;
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local' }),
            createDictationId: () => `dic_${ids++}`,
        });
        await sender.restartStream();
        sender.enqueueSegment('a');
        await client.waitForChunks(1);
        sender.markReleased();
        return { client, sender };
    };

    test('audio kept through a failed reopen never goes to another host by itself', async () => {
        const { client, sender } = await released();
        let dialFailed = Promise.resolve();
        client.beforeStart = () => {
            dialFailed = Promise.reject(new Error('offline'));
            return dialFailed;
        };
        sender.enqueueSegment('b');
        await dialFailed.catch(() => undefined);
        for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
        expect(client.starts).toHaveLength(2);

        client.beforeStart = null;
        client.runtimeGeneration += 1;
        sender.enqueueSegment('c');
        await expect(sender.finish(2)).rejects.toThrow('Runtime changed');
        expect(client.starts).toHaveLength(2);

        sender.cancel();
        await sender.finish(2);
        expect(client.chunks.slice(1).map((chunk) => chunk.audio)).toEqual(['a', 'b', 'c']);
    });

    test('a cancel while the confirm reopens the stream opens no other one', async () => {
        const { client, sender } = await released();
        let release = () => {};
        client.beforeStart = () => new Promise<void>((resolve) => { release = resolve; });
        const finished = sender.finish(0);
        sender.clearAll();
        release();
        await expect(finished).rejects.toThrow('Dictation cancelled');
        expect(client.starts).toHaveLength(2);
        expect(client.finishes).toEqual([]);
    });
});

describe('DictationStreamSender finish across a reconnect', () => {
    test('sends an open finish again after the socket is back and the audio is replayed', async () => {
        const client = new FakeClient();
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local' }),
            createDictationId: () => 'dic_fixed',
        });

        sender.enqueueSegment('a');
        sender.enqueueSegment('b');
        await client.waitForChunks(2);

        // The socket drops after the finish frame went out and the server
        // never answered it; one segment was never acked.
        client.isConnected = false;
        client.ackSeq = 0;
        client.pendingFinish = { dictationId: 'dic_fixed', finalSeq: 1 };

        await sender.resumeStream();

        expect(client.resends).toBe(1);
        // The missing segment is replayed first, the finish goes last: the
        // server must not wait for audio it has not received yet.
        expect(client.events.slice(-2)).toEqual(['chunk:1', 'resend-finish']);
        expect(client.pendingFinish).toBeNull();
    });

    test('takes the finished text when the server was done before the reconnect', async () => {
        const client = new FakeClient();
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local' }),
            createDictationId: () => 'dic_fixed',
        });

        sender.enqueueSegment('a');
        await client.waitForChunks(1);

        client.isConnected = false;
        client.ackSeq = -1;
        client.completedFinal = 'already transcribed';
        const chunksBefore = client.chunks.length;

        const result = await sender.finish(0);

        expect(result).toEqual({ dictationId: 'dic_fixed', text: 'already transcribed' });
        // Nothing is replayed into a stream that is gone, and no second finish
        // is sent for a dictation the server already answered.
        expect(client.chunks.length).toBe(chunksBefore);
        expect(client.finishes.length).toBe(0);
    });

    test('a replay cut off between batches is replayed on the next socket, then the finish', async () => {
        const client = new FakeClient();
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local' }),
            createDictationId: () => 'dic_fixed',
        });
        await sender.restartStream();

        // The socket is down for the whole recording: one resume waits for it
        // while 130 segments pile up, more than one flush batch.
        client.isConnected = false;
        let releaseStart: () => void = () => {};
        client.beforeStart = () => new Promise<void>((resolve) => {
            releaseStart = resolve;
        });
        for (let seq = 0; seq < 130; seq += 1) {
            sender.enqueueSegment(`s${seq}`);
        }
        client.beforeStart = null;
        client.pendingFinish = { dictationId: 'dic_fixed', finalSeq: 129 };

        // The socket drops again after the first batch went out.
        void client.waitForChunks(128).then(() => {
            client.isConnected = false;
        });
        const firstResume = sender.resumeStream();
        releaseStart();
        await firstResume;
        expect(client.chunks.length).toBe(128);
        expect(client.resends).toBe(0);

        // The next socket gets its own resume: the rest of the audio, then the finish.
        client.ackSeq = 127;
        await sender.resumeStream();

        expect(client.chunks.slice(128).map((chunk) => chunk.seq)).toEqual([128, 129]);
        expect(client.events.slice(-3)).toEqual(['chunk:128', 'chunk:129', 'resend-finish']);
        expect(client.resends).toBe(1);
    });
});

// Fork (OCH-051): shared starts, native pacing, captured options, retained audio.
class StreamClient {
    isConnected = true;
    runtimeGeneration = 0;
    blocked = false;
    starts: string[] = [];
    chunks: Array<{ id: string; seq: number; audio: string }> = [];
    finishes: string[] = [];
    listeners = new Set<(connected: boolean) => void>();
    startGate = Promise.resolve();
    async startDictationStream(id: string) {
        this.starts.push(id);
        await this.startGate;
        return { ackSeq: -1 };
    }
    sendDictationStreamChunk(id: string, seq: number, audio: string) {
        if (this.blocked || !this.isConnected) return false;
        this.chunks.push({ id, seq, audio });
        return true;
    }
    async finishDictationStream(id: string) {
        this.finishes.push(id);
        return { text: 'hello' };
    }
    cancelDictationStream(_id: string) {}
    hasPendingFinish() { return false; }
    resendPendingFinish() { return false; }
    takeCompletedFinal() { return null; }
    isStreamActive() { return false; }
    subscribeConnectionStatus(listener: (connected: boolean) => void) {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }
    disconnect() {
        this.isConnected = false;
        for (const listener of this.listeners) listener(false);
    }
}

function setupForkClient() {
    const client = new StreamClient();
    let sequence = 0;
    const sender = new DictationStreamSender({
        client,
        getStartOptions: () => ({}),
        createDictationId: () => `dictation-${++sequence}`,
    });
    return { client, sender };
}

describe('DictationStreamSender (fork, OCH-051)', () => {
    test('shares concurrent eager and audio-triggered starts', async () => {
        const { client, sender } = setupForkClient();
        let release = () => {};
        client.startGate = new Promise<void>((resolve) => { release = resolve; });
        const start = sender.restartStream();
        sender.enqueueSegment('audio');
        const secondStart = sender.restartStream();
        expect(client.starts).toHaveLength(1);
        release();
        await Promise.all([start, secondStart]);
        await sender.finish(0);
        expect(client.chunks).toEqual([{ id: 'dictation-1', seq: 0, audio: 'audio' }]);
        expect(client.finishes).toEqual(['dictation-1']);
    });

    test('rejects a disconnected drain and retains every chunk for explicit replay', async () => {
        const { client, sender } = setupForkClient();
        await sender.restartStream();
        client.blocked = true;
        sender.enqueueSegment('first');
        sender.enqueueSegment('second');
        const finish = sender.finish(1);
        client.disconnect();
        // The hook stops the drain once the client gives the socket up.
        sender.stopWaitingForDrain();
        await expect(finish).rejects.toThrow('Failed to flush dictation stream');
        expect(sender.hasSegments()).toBe(true);
        expect(client.finishes).toEqual([]);
        sender.cancel();
        client.isConnected = true;
        client.blocked = false;
        await sender.finish(1);
        expect(client.chunks.map(({ audio }) => audio)).toEqual(['first', 'second']);
        expect(client.finishes).toEqual(['dictation-2']);
        sender.clearAll();
    });

    test('drains buffered audio across multiple flush turns and finalizes once', async () => {
        const { client, sender } = setupForkClient();
        client.isConnected = false;
        for (let i = 0; i < 400; i++) sender.enqueueSegment(String(i));
        client.isConnected = true;
        await sender.finish(399);
        expect(client.chunks.map(({ seq }) => seq)).toEqual(Array.from({ length: 400 }, (_, i) => i));
        expect(client.finishes).toHaveLength(1);
        sender.clearAll();
    });

    test('paces native replay, captures options once and preserves audio after failure', async () => {
        const client = new StreamClient();
        let changed = false;
        const sender = new DictationStreamSender({ client, getStartOptions: () => ({ provider: changed ? 'local' : 'native-streaming' }) });
        const audio = btoa('a'.repeat(1600)); // 50 ms mono PCM
        await sender.restartStream();
        for (let i = 0; i < 4; i++) sender.enqueueSegment(audio);
        expect(client.chunks).toHaveLength(1);
        const start = performance.now();
        await sender.finish(3);
        expect(performance.now() - start).toBeGreaterThanOrEqual(130);
        sender.fail(new Error('backend rejected'));
        sender.enqueueSegment(audio);
        expect(sender.hasSegments()).toBe(true);
        await expect(sender.finish(4)).rejects.toThrow('backend rejected');
        const previous = client.chunks.length;
        changed = true;
        sender.cancel();
        const replayStart = performance.now();
        await sender.finish(4);
        expect(client.chunks.length - previous).toBe(5);
        expect(performance.now() - replayStart).toBeGreaterThanOrEqual(175);
        sender.clearAll();
    });

    test('cancels a start that becomes ready after cancellation', async () => {
        const { client, sender } = setupForkClient();
        const cancelled: string[] = [];
        client.cancelDictationStream = (id: string) => { cancelled.push(id); };
        let release = () => {};
        client.startGate = new Promise<void>((resolve) => { release = resolve; });
        const start = sender.restartStream();
        sender.cancel();
        release();
        await start;
        expect(cancelled).toContain('dictation-1');
        expect(sender.getDictationId()).toBeNull();
        expect(client.chunks).toEqual([]);
    });
});
