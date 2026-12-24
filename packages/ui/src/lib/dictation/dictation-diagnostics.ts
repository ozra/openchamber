import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeUrlResolver } from '@/lib/runtime-url';
import { delay } from '@/lib/timing/delay';

export type DialPhase = 'connect' | 'auth' | 'auth_done' | 'auth_failed' | 'url' | 'url_done'
    | 'socket_created' | 'socket_open' | 'ready' | 'socket_error' | 'close' | 'connect_timeout' | 'dial_failed';
export type StreamPhase = 'requested' | 'start' | 'trace' | 'ack' | 'finish' | 'finish_accepted' | 'final' | 'error'
    | 'start_timeout' | 'final_timeout' | 'cancel' | 'send_failed';

interface DialEvent {
    event: DialPhase;
    elapsed_ms: number;
    code?: number;
}

interface Diagnostic {
    at: number;
    attempt: number;
    dial_id?: string;
    event: DialPhase | StreamPhase;
    elapsed_ms: number;
    stream?: number;
    trace_id?: string;
    code?: number;
    correction_requested?: boolean;
}

const diagnostics: Diagnostic[] = [];
let nextAttempt = 0;
let nextStream = 0;

function isRecent(attempt: number, stream?: number) {
    return attempt > nextAttempt - 3 && (stream === undefined || stream > nextStream - 3);
}

export function recordDiagnostic(entry: Diagnostic) {
    if (entry.event === 'connect' || entry.event === 'requested') {
        for (let i = diagnostics.length - 1; i >= 0; i--) {
            const row = diagnostics[i];
            if (!isRecent(row.attempt, row.stream)) diagnostics.splice(i, 1);
        }
    }
    if (!isRecent(entry.attempt, entry.stream)) return;
    diagnostics.push(entry);
    if (diagnostics.length > 200) diagnostics.shift();
}

export function readDictationDiagnostics() {
    return diagnostics.map(entry => ({ ...entry }));
}

export function startStreamTrace() {
    return { stream: ++nextStream, started: performance.now() };
}

export function startDialTrace(sameGeneration: () => boolean) {
    const attempt = ++nextAttempt;
    const runtime = getRuntimeUrlResolver();
    const stream = nextStream;
    const dialId = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
    const phases: DialEvent[] = [];
    const started = performance.now();
    const phase = (event: DialPhase, code?: number) => {
        const row: DialEvent = { event, elapsed_ms: Math.round(performance.now() - started) };
        if (Number.isInteger(code)) row.code = code;
        if (phases.length < 16) phases.push(row);
        recordDiagnostic({ at: Date.now(), attempt, dial_id: dialId, ...row });
    };
    phase('connect');
    const current = () => runtime === getRuntimeUrlResolver() && sameGeneration() && isRecent(attempt, stream);
    return { attempt, dialId, phase, reportFailure: () => reportFailedDial(dialId, started, phases, current) };
}

async function reportFailedDial(dial_id: string, started: number, phases: readonly DialEvent[], current: () => boolean) {
    for (const wait of [150, 2000, 10000, 30000]) {
        await delay(wait);
        if (!current()) return;
        try {
            const response = await runtimeFetch('/api/dictation/connection-failure', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ dial_id, age_ms: Math.round(performance.now() - started), phases }),
                isCurrentVisit: current, signal: AbortSignal.timeout(5000),
            });
            if (response.status < 500 && response.status !== 408 && response.status !== 429) return;
        } catch {
            continue;
        }
    }
}
