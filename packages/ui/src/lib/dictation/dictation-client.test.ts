import { expect, test } from 'bun:test';
import { serve, type ServerWebSocket } from 'bun';
import { z } from 'zod';
import { DictationClient } from './dictation-client';
import { createRuntimeUrlResolver, getRuntimeUrlResolver, setRuntimeUrlResolver } from '../runtime-url';
import { setRuntimeUrlAuthToken } from '../runtime-auth';

const controlSchema = z.object({ type: z.string(), dictationId: z.string().optional() });
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// Real sockets and timers; the idle delay is shortened from the production
// 30 seconds. The slack keeps the check independent of close-event scheduling.
const IDLE_CLOSE_DELAY_MS = 300;
const IDLE_WAIT_MS = IDLE_CLOSE_DELAY_MS + 700;

async function withClient(run: (fixture: {
    client: DictationClient;
    holdStarts: Set<string>;
    send: (message: { type: string; dictationId: string; text?: string; error?: string }) => void;
    received: Array<{ type: string; dictationId?: string }>;
}) => Promise<void>) {
    const previousResolver = getRuntimeUrlResolver();
    let peerSocket: ServerWebSocket<undefined> | undefined;
    const holdStarts = new Set<string>();
    const received: Array<{ type: string; dictationId?: string }> = [];
    const server = serve<undefined>({
        hostname: '127.0.0.1', port: 0,
        fetch(request, server) {
            if (server.upgrade(request)) return;
            return new Response('Not found', { status: 404 });
        },
        websocket: {
            open(socket) {
                peerSocket = socket;
                socket.send(JSON.stringify({ type: 'ready' }));
            },
            message(socket, raw) {
                const message = controlSchema.parse(JSON.parse(String(raw)));
                received.push(message);
                if (message.type === 'start' && message.dictationId && !holdStarts.has(message.dictationId)) {
                    socket.send(JSON.stringify({ type: 'ack', dictationId: message.dictationId, ackSeq: -1 }));
                }
                if (message.type === 'finish') {
                    socket.send(JSON.stringify({ type: 'final', dictationId: message.dictationId, text: 'accepted' }));
                }
            },
        },
    });
    setRuntimeUrlResolver(createRuntimeUrlResolver({ apiBaseUrl: `http://127.0.0.1:${server.port}` }));
    setRuntimeUrlAuthToken('dictation-test-token', Date.now() + 600000);
    const client = new DictationClient({ idleCloseDelayMs: IDLE_CLOSE_DELAY_MS });
    try {
        await client.ensureConnected();
        await run({ client, holdStarts, received, send: (message) => {
            if (!peerSocket) throw new Error('Fixture socket is not connected');
            peerSocket.send(JSON.stringify(message));
        } });
    } finally {
        client.cancelAllForRuntimeSwitch();
        peerSocket?.close();
        await server.stop(true);
        setRuntimeUrlResolver(previousResolver);
        setRuntimeUrlAuthToken('', 0);
    }
}

test('recording error followed by retry and final releases the shared socket when idle', () => withClient(async ({ client, send }) => {
    await client.startDictationStream('failed-recording', 'audio/pcm;rate=16000', {});
    let reportError: (error: Error) => void = () => {};
    const reported = new Promise<Error>((resolve) => { reportError = resolve; });
    const unsubscribe = client.onStreamError((id, error) => {
        expect(id).toBe('failed-recording');
        reportError(error);
    });
    send({ type: 'error', dictationId: 'failed-recording', error: 'backend failed' });
    expect((await reported).message).toBe('backend failed');
    unsubscribe();
    await client.startDictationStream('retry-recording', 'audio/pcm;rate=16000', {});
    expect(await client.finishDictationStream('retry-recording', -1)).toEqual({ text: 'accepted' });
    await sleep(IDLE_WAIT_MS);
    expect(client.isConnected).toBe(false);
}), 10000);

test('cancel pending start and repeated late events preserve another active recording', () => withClient(async ({ client, holdStarts, send, received }) => {
    await client.startDictationStream('survivor', 'audio/pcm;rate=16000', {});
    holdStarts.add('cancelled-start');
    const start = client.startDictationStream('cancelled-start', 'audio/pcm;rate=16000', {}).then(() => null, (error: Error) => error);
    // startDictationStream awaits connection readiness before registering its id.
    await Promise.resolve();
    client.cancelDictationStream('cancelled-start');
    expect((await start)?.message).toBe('Dictation cancelled');
    client.cancelDictationStream('cancelled-start');
    send({ type: 'error', dictationId: 'cancelled-start', error: 'late error' });
    send({ type: 'ack', dictationId: 'cancelled-start' });
    await sleep(IDLE_WAIT_MS);
    expect(client.isConnected).toBe(true);
    expect(received.some((message) => message.type === 'start' && message.dictationId === 'cancelled-start')).toBe(true);
    expect(await client.finishDictationStream('survivor', -1)).toEqual({ text: 'accepted' });
    await sleep(IDLE_WAIT_MS);
    expect(client.isConnected).toBe(false);
}), 10000);

test('cancel pending finish and repeated late events preserve another active recording', () => withClient(async ({ client, send }) => {
    await client.startDictationStream('survivor', 'audio/pcm;rate=16000', {});
    await client.startDictationStream('cancelled-finish', 'audio/pcm;rate=16000', {});
    const finish = client.finishDictationStream('cancelled-finish', -1).then(() => null, (error: Error) => error);
    client.cancelDictationStream('cancelled-finish');
    expect((await finish)?.message).toBe('Dictation cancelled');
    client.cancelDictationStream('cancelled-finish');
    send({ type: 'error', dictationId: 'cancelled-finish', error: 'late error' });
    send({ type: 'final', dictationId: 'cancelled-finish', text: 'late final' });
    await sleep(IDLE_WAIT_MS);
    expect(client.isConnected).toBe(true);
    expect(await client.finishDictationStream('survivor', -1)).toEqual({ text: 'accepted' });
    await sleep(IDLE_WAIT_MS);
    expect(client.isConnected).toBe(false);
}), 10000);
