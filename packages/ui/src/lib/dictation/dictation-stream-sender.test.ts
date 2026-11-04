import { describe, expect, test } from 'bun:test';
import { DictationStreamSender } from './dictation-stream-sender';

class StreamClient {
    isConnected = true;
    blocked = false;
    starts: string[] = [];
    chunks: Array<{ id: string; seq: number; audio: string }> = [];
    finishes: string[] = [];
    listeners = new Set<(connected: boolean) => void>();
    startGate = Promise.resolve();
    async startDictationStream(id: string) {
        this.starts.push(id);
        await this.startGate;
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
    subscribeConnectionStatus(listener: (connected: boolean) => void) {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }
    disconnect() {
        this.isConnected = false;
        for (const listener of this.listeners) listener(false);
    }
}

function setup() {
    const client = new StreamClient();
    let sequence = 0;
    const sender = new DictationStreamSender({
        client,
        getStartOptions: () => ({}),
        createDictationId: () => `dictation-${++sequence}`,
    });
    return { client, sender };
}

describe('dictation stream sender', () => {
    test('shares concurrent eager and audio-triggered starts', async () => {
        const { client, sender } = setup();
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
        const { client, sender } = setup();
        await sender.restartStream();
        client.blocked = true;
        sender.enqueueSegment('first');
        sender.enqueueSegment('second');
        const finish = sender.finish(1);
        client.disconnect();
        await expect(finish).rejects.toThrow('Failed to flush dictation stream');
        expect(sender.hasSegments()).toBe(true);
        expect(client.finishes).toEqual([]);
        expect(client.listeners.size).toBe(0);
        sender.resetStreamForReplay();
        client.isConnected = true;
        client.blocked = false;
        await sender.finish(1);
        expect(client.chunks.map(({ audio }) => audio)).toEqual(['first', 'second']);
        expect(client.finishes).toEqual(['dictation-2']);
        sender.clearAll();
    });

    test('drains buffered audio across multiple flush turns and finalizes once', async () => {
        const { client, sender } = setup();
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
        sender.resetStreamForReplay();
        const replayStart = performance.now();
        await sender.finish(4);
        expect(client.chunks.length - previous).toBe(5);
        expect(performance.now() - replayStart).toBeGreaterThanOrEqual(175);
        sender.clearAll();
    });

    test('cancels a start that becomes ready after cancellation', async () => {
        const { client, sender } = setup();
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
