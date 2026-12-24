import { describe, expect, jest, test } from 'bun:test';
import type { RelayTunnelWebSocket } from '@/lib/relay/tunnel-client';
import { DictationClient, readDictationDiagnostics, type DictationClientMessage, type DictationServerMessage } from './dictation-client';
import { DictationStreamSender } from './dictation-stream-sender';
import { serve, type ServerWebSocket } from 'bun';
import { z } from 'zod';
import { createRuntimeUrlResolver, getRuntimeUrlResolver, setRuntimeUrlResolver } from '../runtime-url';
import { setRuntimeUrlAuthToken } from '../runtime-auth';

function deferred() {
    let resolve = () => {};
    const promise = new Promise<void>((done) => { resolve = done; });
    return { promise, resolve };
}

/**
 * Socket-level tests for the reconnect bookkeeping: a start or a finish whose
 * frame died with the socket must be sent again once, and a `final` that
 * arrives before anyone waits for it must not be lost.
 */

class FakeSocket implements RelayTunnelWebSocket {
    readyState = 0;
    sent: DictationClientMessage[] = [];
    onopen: RelayTunnelWebSocket['onopen'] = null;
    onmessage: RelayTunnelWebSocket['onmessage'] = null;
    onclose: RelayTunnelWebSocket['onclose'] = null;
    onerror: RelayTunnelWebSocket['onerror'] = null;
    started = deferred();

    send(data: string): void {
        const message: DictationClientMessage = JSON.parse(data);
        this.sent.push(message);
        if (message.type === 'start') this.started.resolve();
    }

    close(): void {
        this.readyState = 3;
    }

    open(): void {
        this.readyState = 1;
        this.onopen?.();
        this.emit({ type: 'ready' });
    }

    emit(message: DictationServerMessage): void {
        this.onmessage?.({ data: JSON.stringify(message) });
    }

    /** The socket dies without the peer answering. */
    drop(): void {
        this.readyState = 3;
        this.onclose?.({ code: 1006, reason: '' });
    }
}

const FORMAT = 'audio/pcm;rate=16000;bits=16';

function setup() {
    const first = new FakeSocket();
    const second = new FakeSocket();
    const reconnected = deferred();
    let connections = 0;
    const client = new DictationClient(async () => {
        const socket = connections++ === 0 ? first : second;
        queueMicrotask(() => queueMicrotask(() => {
            socket.open();
            if (socket === second) reconnected.resolve();
        }));
        return socket;
    });
    return { client, first, second, reconnected: reconnected.promise };
}

async function startedClient({ client, first }: ReturnType<typeof setup>, dictationId: string) {
    const started = client.startDictationStream(dictationId, FORMAT, { provider: 'local' });
    await first.started.promise;
    return { started, socket: first };
}

describe('DictationClient reconnect', () => {
    test('distinguishes a stalled dial from an open socket missing ready, keeping only bounded metadata', async () => {
        const stalled = new DictationClient(async phase => {
            phase('auth');
            await deferred().promise;
            return new FakeSocket();
        });
        await expect(stalled.ensureConnected(250)).rejects.toThrow('timed out');
        expect(readDictationDiagnostics().slice(-3).map(row => row.event)).toEqual(['connect', 'auth', 'connect_timeout']);
        const socket = new FakeSocket();
        const client = new DictationClient(async () => socket);
        const waiting = client.ensureConnected(250);
        await Promise.resolve();
        socket.onopen?.();
        await expect(waiting).rejects.toThrow('timed out');
        socket.onclose?.({ code: 1006, reason: 'sensitive' });
        const rows = readDictationDiagnostics();
        expect(rows.slice(-3).map(row => row.event)).toEqual(['socket_open', 'connect_timeout', 'close']);
        expect(rows.at(-1)?.code).toBe(1006);
        expect(JSON.stringify(rows)).not.toContain('sensitive');
        for (let i = 0; i < 205; i++) socket.onclose?.({ code: 1006, reason: 'sensitive' });
        expect(readDictationDiagnostics()).toHaveLength(200);
    });

    test('links the server trace to the stream without copying untrusted payloads', async () => {
        const { client, first } = setup();
        const dictationId = 'sensitive-id';
        const trace_id = 'ab'.repeat(16);
        const started = client.startDictationStream(dictationId, FORMAT, {
            correct: true, openaiCompatible: { apiKey: 'sensitive-key', baseUrl: 'sensitive-url' },
        });
        await first.started.promise;
        first.emit({ type: 'trace', dictationId, trace_id: 'sensitive' });
        first.emit({ type: 'trace', dictationId, trace_id });
        first.emit({ type: 'ack', dictationId });
        await started;
        client.sendDictationStreamChunk(dictationId, 0, 'sensitive-audio');
        const finish = client.finishDictationStream(dictationId, 0);
        first.emit({ type: 'final', dictationId, text: 'sensitive-text' });
        await finish;
        const rows = readDictationDiagnostics();
        expect(rows.filter(row => row.trace_id === trace_id).map(row => row.event)).toEqual(['trace', 'ack', 'finish', 'final']);
        expect(rows.find(row => row.stream === rows.at(-1)?.stream)?.correction_requested).toBe(true);
        expect(JSON.stringify(rows)).not.toContain('sensitive');
        rows.pop();
        expect(readDictationDiagnostics().at(-1)?.event).toBe('final');
        client.cancelAllForRuntimeSwitch();
    });
    test('a dropped socket fails native capture but still resends a local start', async () => {
        const { client, first, second } = setup();
        const failures: string[] = [];
        client.subscribeStreamError((id) => failures.push(id));
        const native = client.startDictationStream('native', FORMAT, { provider: 'native-streaming' });
        await first.started.promise;
        first.emit({ type: 'ack', dictationId: 'native', ackSeq: -1 });
        await native;
        const local = client.startDictationStream('local', FORMAT, { provider: 'local' });
        await Promise.resolve();

        first.drop();
        await second.started.promise;
        expect(failures).toEqual(['native']);
        expect(client.isStreamActive('native')).toBe(false);
        expect(second.sent.filter(({ type }) => type === 'start').map(({ dictationId }) => dictationId)).toEqual(['local']);
        second.emit({ type: 'ack', dictationId: 'local', ackSeq: 2 });
        expect(await local).toEqual({ ackSeq: 2 });
        client.cancelAllForRuntimeSwitch();
    });

    test('sends a start whose frame died with the socket again after the reconnect', async () => {
        const fixtures = setup();
        const { client, second } = fixtures;
        const { started, socket } = await startedClient(fixtures, 'd1');

        // The start went into a socket that died before the ack came.
        socket.drop();
        await second.started.promise;
        const resent = second.sent.find((message) => message.type === 'start');
        expect(resent?.dictationId).toBe('d1');
        expect(resent?.format).toBe(FORMAT);

        // One ack from the server resolves the original start promise.
        second.emit({ type: 'ack', dictationId: 'd1', ackSeq: 4 });
        expect(await started).toEqual({ ackSeq: 4 });

        client.cancelDictationStream('d1');
    });

    test('sends an open finish again after the reconnect, and takes the final', async () => {
        const fixtures = setup();
        const { client, second, reconnected } = fixtures;
        const { started, socket } = await startedClient(fixtures, 'd1');
        socket.emit({ type: 'ack', dictationId: 'd1', ackSeq: 2 });
        await started;

        const finished = client.finishDictationStream('d1', 2);
        expect(socket.sent.filter((message) => message.type === 'finish').length).toBe(1);

        // The finish frame died with the socket: the server never answered.
        socket.drop();
        await reconnected;

        // The sender re-attaches the stream with a resumed start, replays what
        // is missing, and only then resends the finish.
        const resumed = client.startDictationStream('d1', FORMAT, { provider: 'local' });
        await second.started.promise;
        second.emit({ type: 'ack', dictationId: 'd1', ackSeq: 2 });
        await resumed;

        expect(client.hasPendingFinish('d1')).toBe(true);
        expect(client.resendPendingFinish('d1')).toBe(true);
        expect(second.sent.filter((message) => message.type === 'finish').length).toBe(1);
        // Only once per reconnect.
        expect(client.resendPendingFinish('d1')).toBe(false);

        second.emit({ type: 'final', dictationId: 'd1', text: 'hello world' });
        expect(await finished).toEqual({ text: 'hello world' });
        expect(client.hasPendingFinish('d1')).toBe(false);
    });

    test('holds a final that arrives before the finish was asked for', async () => {
        const fixtures = setup();
        const { client } = fixtures;
        const { started, socket } = await startedClient(fixtures, 'd1');
        socket.emit({ type: 'ack', dictationId: 'd1', ackSeq: 1 });
        await started;

        // The server answered a resumed start of a dictation it had already
        // finished. The sender is still on its way to finish().
        socket.emit({ type: 'final', dictationId: 'd1', text: 'already done' });

        const finished = client.finishDictationStream('d1', 1);
        expect(await finished).toEqual({ text: 'already done' });
        // Nothing is sent into a stream that no longer exists.
        expect(socket.sent.filter((message) => message.type === 'finish').length).toBe(0);
    });

    test('reports an error frame that no open start or finish is waiting for', async () => {
        const fixtures = setup();
        const { client } = fixtures;
        const seen: Array<{ dictationId: string; message: string; retryable: boolean }> = [];
        const unsubscribe = client.subscribeStreamError((dictationId, error) => {
            seen.push({ dictationId, message: error.message, retryable: error.retryable });
        });

        const { started, socket } = await startedClient(fixtures, 'd1');
        socket.emit({ type: 'ack', dictationId: 'd1', ackSeq: 0 });
        await started;

        // Nothing is pending: the dictation is running, the stream is dead.
        socket.emit({ type: 'error', dictationId: 'd1', error: 'Dictation stream not started', retryable: true });

        expect(seen).toEqual([
            { dictationId: 'd1', message: 'Dictation stream not started', retryable: true },
        ]);

        unsubscribe();
        client.cancelDictationStream('d1');
    });
});

/**
 * The sender and the client together, through the client's own pending-start
 * map: the races between a start resent on reconnect and the sender's resume
 * live in the space between the two.
 */
describe('DictationClient with the stream sender', () => {
    const startFrames = (socket: FakeSocket, dictationId: string) =>
        socket.sent.filter((message) => message.type === 'start' && message.dictationId === dictationId);

    test('a resume after the reconnect joins the start that was resent, not a second one', async () => {
        const fixtures = setup();
        const { client, first, second, reconnected } = fixtures;
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local' }),
            createDictationId: () => 'd1',
        });

        const opened = sender.restartStream();
        await first.started.promise;
        // The start died with the socket before its ack.
        first.drop();
        await reconnected;

        // The connection listener resumes the stream, as useDictation does.
        const resumed = sender.resumeStream();
        expect(startFrames(second, 'd1').length).toBe(1);

        second.emit({ type: 'ack', dictationId: 'd1', ackSeq: -1 });
        await Promise.all([opened, resumed]);

        sender.enqueueSegment('AAAA');
        expect(sender.getDictationId()).toBe('d1');
        expect(second.sent.filter((message) => message.type === 'chunk').map((message) => message.dictationId)).toEqual(['d1']);
        client.cancelDictationStream('d1');
    });

    test('a cancel while the socket is down ends the dictation without a resend or an error', async () => {
        const fixtures = setup();
        const { client, first, second } = fixtures;
        const errors: string[] = [];
        client.subscribeStreamError((_, error) => errors.push(error.message));
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local' }),
            createDictationId: () => 'd1',
        });

        const opened = sender.restartStream();
        await first.started.promise;
        first.drop();

        sender.cancel();
        await opened;

        // A connection that comes back anyway carries nothing for it.
        await client.ensureConnected();
        expect(second.sent).toEqual([]);
        expect(errors).toEqual([]);
    });
});

describe('DictationClient runtime switch', () => {
    test('a dial still opening when the runtime switches never becomes the socket', async () => {
        const socket = new FakeSocket();
        const client = new DictationClient(async () => socket);

        const connecting = client.ensureConnected();
        await Promise.resolve();
        client.cancelAllForRuntimeSwitch();
        socket.open();

        await expect(connecting).rejects.toThrow('Runtime changed');
        expect(client.isConnected).toBe(false);
        expect(socket.readyState).toBe(3);
    });
});

describe('DictationClient reconnect budget', () => {
    test('a recording with nothing pending hears that the connection is gone for good', async () => {
        const first = new FakeSocket();
        let dials = 0;
        const client = new DictationClient(async () => {
            dials += 1;
            if (dials > 1) {
                throw new Error('offline');
            }
            queueMicrotask(() => queueMicrotask(() => first.open()));
            return first;
        }, { delaysMs: [0, 0], budgetMs: 1000 });
        const lost = new Promise<string>((resolve) => {
            client.subscribeStreamError((dictationId, error) => resolve(`${dictationId}: ${error.message}`));
        });

        const started = client.startDictationStream('d1', FORMAT, { provider: 'local' });
        await first.started.promise;
        first.emit({ type: 'ack', dictationId: 'd1', ackSeq: -1 });
        await started;

        first.drop();

        expect(await lost).toBe('d1: Dictation connection lost');
        expect(dials).toBe(3);
    });

    test('a token fetch that never answers still ends the recording within the budget', async () => {
        const first = new FakeSocket();
        let dials = 0;
        const client = new DictationClient(() => {
            dials += 1;
            if (dials > 1) {
                return new Promise<RelayTunnelWebSocket>(() => {});
            }
            queueMicrotask(() => queueMicrotask(() => first.open()));
            return Promise.resolve(first);
        }, { delaysMs: [0, 0], budgetMs: 300 });
        const lost = new Promise<string>((resolve) => {
            client.subscribeStreamError((dictationId, error) => resolve(`${dictationId}: ${error.message}`));
        });

        const started = client.startDictationStream('d1', FORMAT, { provider: 'local' });
        await first.started.promise;
        first.emit({ type: 'ack', dictationId: 'd1', ackSeq: -1 });
        await started;

        first.drop();

        expect(await lost).toBe('d1: Dictation connection lost');
    });
});

describe('DictationClient and sender after the stream is given up', () => {
    async function recording(openAfterFirst: () => Promise<RelayTunnelWebSocket>) {
        const first = new FakeSocket();
        let dials = 0;
        const client = new DictationClient(() => {
            dials += 1;
            if (dials > 1) {
                return openAfterFirst();
            }
            queueMicrotask(() => queueMicrotask(() => first.open()));
            return Promise.resolve(first);
        }, { delaysMs: [0], budgetMs: 1000 });
        const sender = new DictationStreamSender({
            client,
            getStartOptions: () => ({ provider: 'local' }),
            createDictationId: () => 'd1',
        });
        const streamError = new Promise<string>((resolve) => {
            client.subscribeStreamError((_, error) => resolve(error.message));
        });
        const started = sender.restartStream();
        await first.started.promise;
        first.emit({ type: 'ack', dictationId: 'd1', ackSeq: -1 });
        await started;
        sender.enqueueSegment('a');
        return { client, sender, streamError, first, dials: () => dials };
    }

    // A resume dials synchronously inside enqueueSegment, so the dial count
    // right after it shows whether the segment reopened the connection.

    test('a mic tail after the reconnect gave up stays in the buffer, no new dial', async () => {
        let offline = true;
        const { client, sender, streamError, first, dials } = await recording(() => {
            if (offline) return Promise.reject(new Error('offline'));
            return Promise.resolve(new FakeSocket());
        });

        first.drop();
        expect(await streamError).toBe('Dictation connection lost');
        const dialsAfterLoss = dials();

        // The host is reachable again when the mic flushes its tail on stop.
        offline = false;
        sender.enqueueSegment('tail');

        expect(dials()).toBe(dialsAfterLoss);
        expect(client.isConnected).toBe(false);
        expect(sender.getFinalSeq()).toBe(1);
    });

    test('a runtime switch ends the recording and keeps its audio off the new host', async () => {
        const { client, sender, streamError, dials } = await recording(() => Promise.resolve(new FakeSocket()));

        client.cancelAllForRuntimeSwitch();
        expect(await streamError).toBe('Runtime changed');

        sender.enqueueSegment('b');

        expect(dials()).toBe(1);
    });
});

const controlSchema = z.object({ type: z.string(), dictationId: z.string().optional() });
const IDLE_CLOSE_DELAY_MS = 30000;

async function drainPeerMessages(client: DictationClient, send: (message: DictationServerMessage) => void) {
    const received = deferred();
    const unsubscribe = client.onPartial((id) => { if (id === 'survivor') received.resolve(); });
    try {
        send({ type: 'partial', dictationId: 'survivor', text: 'still recording' });
        await received.promise;
    } finally {
        unsubscribe();
    }
}

test('a socket without ready reports only dial metadata over HTTP and retries a transient failure', async () => {
    const previous = getRuntimeUrlResolver();
    const reports: string[] = [];
    const received = deferred();
    let dial: string | null = null;
    const server = serve({
        hostname: '127.0.0.1', port: 0,
        async fetch(request, server) {
            const url = new URL(request.url);
            if (url.pathname === '/api/dictation/connection-failure' && request.method === 'POST') {
                reports.push(await request.text());
                if (reports.length === 2) received.resolve();
                return new Response(null, { status: reports.length === 1 ? 503 : 204 });
            }
            dial = url.searchParams.get('dial_id');
            if (!server.upgrade(request)) return new Response(null, { status: 404 });
        },
        websocket: { message() {} },
    });
    const client = new DictationClient();
    try {
        setRuntimeUrlResolver(createRuntimeUrlResolver({ apiBaseUrl: `http://127.0.0.1:${server.port}` }));
        setRuntimeUrlAuthToken('private-test-token', Date.now() + 600000);
        await expect(client.ensureConnected(250)).rejects.toThrow('timed out');
        await received.promise;
        const schema = z.object({ dial_id: z.string().regex(/^[a-f0-9]{32}$/), age_ms: z.number(),
            phases: z.array(z.object({ event: z.string() })) });
        const [initial, retry] = reports.map(raw => schema.parse(JSON.parse(raw)));
        expect(retry.age_ms > initial.age_ms).toBe(true);
        expect(retry.dial_id).toBe(dial);
        expect(initial.dial_id).toBe(dial);
        expect(retry.phases.map(p => p.event)).toContain('socket_open');
        expect(retry.phases.map(p => p.event)).toContain('connect_timeout');
        expect(/private-test-token|127\.0\.0\.1|oc_url_token/.test(reports.join(''))).toBe(false);
    } finally {
        client.cancelAllForRuntimeSwitch();
        setRuntimeUrlResolver(previous);
        setRuntimeUrlAuthToken('', 0);
        await server.stop(true);
    }
});

async function withClient(run: (fixture: {
    client: DictationClient;
    holdStarts: Set<string>;
    send: (message: DictationServerMessage) => void;
    heldStartReceived: Promise<void>;
}) => Promise<void>) {
    const previousResolver = getRuntimeUrlResolver();
    let peerSocket: ServerWebSocket<undefined> | undefined;
    const holdStarts = new Set<string>();
    const heldStartReceived = deferred();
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
                if (message.type === 'start' && message.dictationId) {
                    if (holdStarts.has(message.dictationId)) heldStartReceived.resolve();
                    else socket.send(JSON.stringify({ type: 'ack', dictationId: message.dictationId, ackSeq: -1 }));
                }
                if (message.type === 'finish') {
                    socket.send(JSON.stringify({ type: 'final', dictationId: message.dictationId, text: 'accepted' }));
                }
            },
        },
    });
    setRuntimeUrlResolver(createRuntimeUrlResolver({ apiBaseUrl: `http://127.0.0.1:${server.port}` }));
    setRuntimeUrlAuthToken('dictation-test-token', Date.now() + 600000);
    const client = new DictationClient(undefined, undefined, IDLE_CLOSE_DELAY_MS);
    jest.useFakeTimers();
    try {
        await client.ensureConnected();
        await run({ client, holdStarts, heldStartReceived: heldStartReceived.promise, send: (message) => {
            if (!peerSocket) throw new Error('Fixture socket is not connected');
            peerSocket.send(JSON.stringify(message));
        } });
    } finally {
        client.cancelAllForRuntimeSwitch();
        jest.useRealTimers();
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
    const unsubscribe = client.subscribeStreamError((id, error) => {
        expect(id).toBe('failed-recording');
        reportError(error);
    });
    send({ type: 'error', dictationId: 'failed-recording', error: 'backend failed' });
    expect((await reported).message).toBe('backend failed');
    unsubscribe();
    await client.startDictationStream('retry-recording', 'audio/pcm;rate=16000', {});
    expect(await client.finishDictationStream('retry-recording', -1)).toEqual({ text: 'accepted' });
    jest.advanceTimersByTime(IDLE_CLOSE_DELAY_MS);
    expect(client.isConnected).toBe(false);
}), 10000);

test('cancel pending start and repeated late events preserve another active recording', () => withClient(async ({ client, holdStarts, heldStartReceived, send }) => {
    await client.startDictationStream('survivor', 'audio/pcm;rate=16000', {});
    holdStarts.add('cancelled-start');
    const start = client.startDictationStream('cancelled-start', 'audio/pcm;rate=16000', {}).then(() => null, (error: Error) => error);
    await heldStartReceived;
    client.cancelDictationStream('cancelled-start');
    expect((await start)?.message).toBe('Dictation cancelled');
    client.cancelDictationStream('cancelled-start');
    send({ type: 'error', dictationId: 'cancelled-start', error: 'late error' });
    send({ type: 'ack', dictationId: 'cancelled-start' });
    await drainPeerMessages(client, send);
    jest.advanceTimersByTime(IDLE_CLOSE_DELAY_MS);
    expect(client.isConnected).toBe(true);
    expect(await client.finishDictationStream('survivor', -1)).toEqual({ text: 'accepted' });
    jest.advanceTimersByTime(IDLE_CLOSE_DELAY_MS);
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
    await drainPeerMessages(client, send);
    jest.advanceTimersByTime(IDLE_CLOSE_DELAY_MS);
    expect(client.isConnected).toBe(true);
    expect(await client.finishDictationStream('survivor', -1)).toEqual({ text: 'accepted' });
    jest.advanceTimersByTime(IDLE_CLOSE_DELAY_MS);
    expect(client.isConnected).toBe(false);
}), 10000);
