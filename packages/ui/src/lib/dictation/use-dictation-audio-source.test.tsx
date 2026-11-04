import React, { act } from 'react';
import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { useDictationAudioSource, type DictationAudioSource } from './use-dictation-audio-source';

function deferred<T>() {
    let resolve: (value: T) => void = () => {};
    let reject: (error: Error) => void = () => {};
    const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

class Node {
    connect() {}
    disconnect() {}
}
class Processor extends Node {
    onaudioprocess: ((event: { inputBuffer: { getChannelData: () => Float32Array } }) => void) | null = null;
    samples(input: Float32Array) {
        this.onaudioprocess?.({ inputBuffer: { getChannelData: () => input } });
    }
}

async function withCapture(run: (fixture: {
    api: DictationAudioSource;
    permission: ReturnType<typeof deferred<{ getTracks: () => Array<{ stop: () => void }> }>>;
    resume: ReturnType<typeof deferred<void>>;
    processor: Processor;
    chunks: string[];
    stream: { getTracks: () => Array<{ stop: () => void }> };
    stopped: () => number;
    closed: () => number;
    setMuted: (muted: boolean) => void;
    unmount: () => Promise<void>;
}) => Promise<void>) {
    const dom = new Window({ url: 'http://localhost' });
    const originals = new Map<string, PropertyDescriptor | undefined>();
    for (const [name, value] of Object.entries({ window: dom, document: dom.document, navigator: dom.navigator, IS_REACT_ACT_ENVIRONMENT: true })) {
        originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
        Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    }
    const permission = deferred<{ getTracks: () => Array<{ stop: () => void }> }>();
    const resume = deferred<void>();
    const processor = new Processor();
    let stopped = 0;
    let closed = 0;
    const track = { readyState: 'live', muted: false, stop: () => { stopped++; } };
    const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
    Object.defineProperty(dom.navigator, 'mediaDevices', { value: { getUserMedia: () => permission.promise } });
    class Context {
        state = 'suspended';
        sampleRate = 16000;
        destination = new Node();
        resume() { return resume.promise.then(() => { this.state = 'running'; }); }
        close() { this.state = 'closed'; closed++; return Promise.resolve(); }
        createMediaStreamSource() { return new Node(); }
        createScriptProcessor() { return processor; }
        createGain() { return Object.assign(new Node(), { gain: { value: 1 } }); }
    }
    Object.defineProperty(dom, 'AudioContext', { value: Context });
    const chunks: string[] = [];
    let mountedApi: DictationAudioSource | undefined;
    function Host() {
        mountedApi = useDictationAudioSource({ onPcmSegment: (chunk) => chunks.push(chunk) });
        return null;
    }
    const { createRoot } = await import('react-dom/client');
    const root = createRoot(document.createElement('div'));
    let mounted = true;
    const unmount = async () => { if (mounted) { mounted = false; await act(async () => root.unmount()); } };
    try {
        await act(async () => root.render(<Host />));
        if (!mountedApi) throw new Error('Capture hook not mounted');
        await run({ api: mountedApi, permission, resume, processor, chunks, stream, stopped: () => stopped, closed: () => closed, setMuted: (muted) => { track.muted = muted; }, unmount });
    } finally {
        await unmount();
        for (const [name, descriptor] of originals) {
            if (descriptor) Object.defineProperty(globalThis, name, descriptor);
            else Reflect.deleteProperty(globalThis, name);
        }
    }
}

test('waits for permission, context resume and first samples; keeps opening PCM', () => withCapture(async (f) => {
    let ready = false;
    const start = f.api.start().then(() => { ready = true; });
    await Promise.resolve();
    expect(ready).toBe(false);
    f.permission.resolve(f.stream);
    await Promise.resolve();
    expect(ready).toBe(false);
    f.resume.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ready).toBe(false);
    const onset = new Float32Array([0.25, -0.5, 0.75]);
    f.processor.samples(onset);
    await start;
    expect(ready).toBe(true);
    await f.api.stop();
    expect(f.chunks.length).toBe(1);
    const bytes = Uint8Array.from(atob(f.chunks[0]), (c) => c.charCodeAt(0));
    expect(Array.from(new Int16Array(bytes.buffer))).toEqual([8192, -16384, 24575]);
    expect(f.stopped()).toBe(1);
}));

test('resume failure is visible and releases the microphone', () => withCapture(async (f) => {
    const start = f.api.start();
    const observed = start.then(() => null, (error: Error) => error);
    f.permission.resolve(f.stream);
    f.resume.reject(new Error('Audio activation refused'));
    const error = await observed;
    expect(error).toBeInstanceOf(Error);
    expect(error?.message).toBe('Audio activation refused');
    expect(f.stopped()).toBe(1);
    expect(f.closed()).toBe(1);
}));

test('a running callback from a muted microphone does not announce readiness', () => withCapture(async (f) => {
    let ready = false;
    const start = f.api.start().then(() => { ready = true; });
    f.permission.resolve(f.stream);
    f.resume.resolve();
    f.setMuted(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    f.processor.samples(new Float32Array(4));
    await Promise.resolve();
    expect(ready).toBe(false);
    f.setMuted(false);
    f.processor.samples(new Float32Array([0.5]));
    await start;
    expect(ready).toBe(true);
    await f.api.stop();
}));

test('cancel while permission is pending stops a late microphone without samples', () => withCapture(async (f) => {
    const start = f.api.start().catch((error: Error) => error);
    await f.api.stop();
    expect(await start).toBeInstanceOf(Error);
    f.permission.resolve(f.stream);
    f.resume.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(f.stopped()).toBe(1);
    expect(f.chunks).toEqual([]);
}));

test('unmount during context preparation retires the start and mic', () => withCapture(async (f) => {
    const start = f.api.start().catch((error: Error) => error);
    f.permission.resolve(f.stream);
    await Promise.resolve();
    await f.unmount();
    expect(await start).toBeInstanceOf(Error);
    f.resume.resolve();
    expect(f.stopped()).toBeGreaterThanOrEqual(1);
    expect(f.chunks).toEqual([]);
}));
