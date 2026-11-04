/**
 * Microphone capture for dictation.
 *
 * Captures mono audio via getUserMedia, taps it with a ScriptProcessorNode
 * (universally supported, including iOS WKWebView), resamples Float32 to
 * 16 kHz PCM16LE, and emits ~1-second base64 chunks plus a normalized RMS
 * level for the waveform.
 *
 * The level is delivered by subscription rather than React state: it updates
 * on every audio callback (~12 Hz), and routing that through state re-rendered
 * the whole dictation overlay at the same rate.
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';

export interface DictationAudioSourceConfig {
    onPcmSegment: (base64Pcm: string) => void;
    onError?: (error: Error) => void;
}

export type DictationLevelListener = (level: number) => void;

export interface DictationAudioSource {
    start: () => Promise<void>;
    stop: () => Promise<void>;
    /** Subscribe to the normalized (0..1) mic level. Returns an unsubscribe. */
    subscribeLevel: (listener: DictationLevelListener) => () => void;
}

const OUTPUT_RATE = 16000;
const CHUNK_SAMPLES = OUTPUT_RATE; // ~1s per chunk

const getAudioContextCtor = (): typeof AudioContext | null => {
    if (typeof window === 'undefined') {
        return null;
    }
    const win = window as typeof window & { webkitAudioContext?: typeof AudioContext };
    return win.AudioContext || win.webkitAudioContext || null;
};

const floatToInt16 = (sample: number): number => {
    const clamped = Math.max(-1, Math.min(1, sample));
    return clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
};

const resampleToPcm16 = (input: Float32Array, inputRate: number, outputRate: number): Int16Array => {
    if (input.length === 0) {
        return new Int16Array(0);
    }
    if (inputRate === outputRate) {
        const out = new Int16Array(input.length);
        for (let i = 0; i < input.length; i++) {
            out[i] = floatToInt16(input[i]);
        }
        return out;
    }

    const ratio = inputRate / outputRate;
    const outputLength = Math.max(1, Math.round(input.length / ratio));
    const out = new Int16Array(outputLength);
    for (let i = 0; i < outputLength; i++) {
        const sourceIndex = i * ratio;
        const i0 = Math.floor(sourceIndex);
        const i1 = Math.min(input.length - 1, i0 + 1);
        const frac = sourceIndex - i0;
        out[i] = floatToInt16(input[i0] * (1 - frac) + input[i1] * frac);
    }
    return out;
};

const concatInt16 = (a: Int16Array, b: Int16Array): Int16Array => {
    if (a.length === 0) {
        return b;
    }
    if (b.length === 0) {
        return a;
    }
    const out = new Int16Array(a.length + b.length);
    out.set(a, 0);
    out.set(b, a.length);
    return out;
};

const int16ToBase64 = (pcm: Int16Array): string => {
    const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
};

interface CaptureGraph {
    stream: MediaStream | null;
    context: AudioContext | null;
    source: MediaStreamAudioSourceNode | null;
    processor: ScriptProcessorNode | null;
    gain: GainNode | null;
    pending: Int16Array;
    started: boolean;
    cancelStart?: (reason?: Error) => void;
}

const emptyGraph = (): CaptureGraph => ({
    stream: null,
    context: null,
    source: null,
    processor: null,
    gain: null,
    pending: new Int16Array(0),
    started: false,
});

const safeDisconnect = (node: AudioNode | null): void => {
    if (!node) {
        return;
    }
    try {
        node.disconnect();
    } catch {
        // no-op
    }
};

export const isDictationCaptureSupported = (): boolean => {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') {
        return false;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        return false;
    }
    return getAudioContextCtor() !== null;
};

export function useDictationAudioSource(config: DictationAudioSourceConfig): DictationAudioSource {
    const levelListenersRef = useRef(new Set<DictationLevelListener>());
    const emitLevel = useCallback((level: number) => {
        for (const listener of levelListenersRef.current) {
            listener(level);
        }
    }, []);
    const subscribeLevel = useCallback((listener: DictationLevelListener) => {
        levelListenersRef.current.add(listener);
        return () => {
            levelListenersRef.current.delete(listener);
        };
    }, []);

    const onPcmSegmentRef = useRef(config.onPcmSegment);
    const onErrorRef = useRef(config.onError);
    useEffect(() => {
        onPcmSegmentRef.current = config.onPcmSegment;
        onErrorRef.current = config.onError;
    }, [config.onPcmSegment, config.onError]);

    const graphRef = useRef<CaptureGraph>(emptyGraph());
    const startPromiseRef = useRef<Promise<void> | null>(null);

    const beginCapture = useCallback(async (): Promise<void> => {
        if (
            typeof navigator === 'undefined' ||
            !navigator.mediaDevices ||
            typeof navigator.mediaDevices.getUserMedia !== 'function'
        ) {
            throw new Error('Microphone capture is not supported in this environment');
        }

        const AudioContextCtor = getAudioContextCtor();
        if (!AudioContextCtor) {
            throw new Error('AudioContext unavailable');
        }

        // Construct/resume inside the user's gesture, before permission waits.
        // Publish ownership before either await so Cancel can retire this start.
        const graph = emptyGraph();
        const context = new AudioContextCtor();
        graph.context = context;
        graphRef.current = graph;
        const resumed = (async () => {
            try {
                await context.resume();
                return null;
            } catch (error) {
                return error instanceof Error ? error : new Error(String(error));
            }
        })();
        let captureReady = () => {};
        const firstSamples = new Promise<void>((resolve) => {
            captureReady = resolve;
        });
        const cancelled = new Promise<never>((_resolve, reject) => {
            graph.cancelStart = (reason) => reject(reason || new Error('Dictation capture cancelled'));
        });
        void resumed.then((error) => { if (error) graph.cancelStart?.(error); });
        // Permission can outlive cancellation; keep the rejection observed.
        void cancelled.catch(() => undefined);
        try {
            const stream = await Promise.race([navigator.mediaDevices.getUserMedia({
                audio: {
                    channelCount: 1,
                    noiseSuppression: true,
                    echoCancellation: true,
                    autoGainControl: true,
                },
            }).then((stream) => {
                if (graphRef.current !== graph) {
                    stream.getTracks().forEach((track) => track.stop());
                    throw new Error('Dictation capture cancelled');
                }
                return stream;
            }), cancelled]);

            if (graphRef.current !== graph) {
                stream.getTracks().forEach((track) => track.stop());
                throw new Error('Dictation capture cancelled');
            }
            graph.stream = stream;

            const source = context.createMediaStreamSource(stream);
            const processor = context.createScriptProcessor(4096, 1, 1);
            const gain = context.createGain();
            gain.gain.value = 0;

            Object.assign(graph, { source, processor, gain, started: true });

            processor.onaudioprocess = (event) => {
                if (graphRef.current !== graph || !graph.started) {
                    return;
                }
                const input = event.inputBuffer.getChannelData(0);
                if (input.length === 0 || context.state !== 'running') return;

                let sumSquares = 0;
                for (let i = 0; i < input.length; i++) {
                    sumSquares += input[i] * input[i];
                }
                const rms = Math.sqrt(sumSquares / Math.max(1, input.length));
                emitLevel(Math.min(1, Math.max(0, rms * 2)));

                const next = resampleToPcm16(input, context.sampleRate, OUTPUT_RATE);
                graph.pending = concatInt16(graph.pending, next);

                while (graph.pending.length >= CHUNK_SAMPLES) {
                    const chunk = graph.pending.slice(0, CHUNK_SAMPLES);
                    graph.pending = graph.pending.slice(CHUNK_SAMPLES);
                    onPcmSegmentRef.current(int16ToBase64(chunk));
                }
                // Keep the first samples before announcing capture readiness.
                if (stream.getAudioTracks().some((track) => track.readyState === 'live' && !track.muted)) {
                    captureReady();
                }
            };

            source.connect(processor);
            processor.connect(gain);
            gain.connect(context.destination);
            const resumeError = await Promise.race([resumed, cancelled]);
            if (resumeError) throw resumeError;
            if (context.state !== 'running') throw new Error('Microphone audio context is not running');
            // A running context with a connected graph can still take a callback
            // to become usable on Firefox. Do not invite speech before that.
            const timeout = setTimeout(() => graph.cancelStart?.(new Error('Microphone did not deliver audio samples')), 10000);
            try {
                await Promise.race([firstSamples, cancelled]);
            } finally {
                clearTimeout(timeout);
            }
            if (graphRef.current !== graph) throw new Error('Dictation capture cancelled');
            graph.cancelStart = undefined;
        } catch (error) {
            graph.started = false;
            safeDisconnect(graph.processor);
            safeDisconnect(graph.source);
            safeDisconnect(graph.gain);
            graph.stream?.getTracks().forEach((track) => {
                try {
                    track.stop();
                } catch {
                    // no-op
                }
            });
            try {
                await context.close();
            } catch {
                // no-op
            }
            if (graphRef.current === graph) graphRef.current = emptyGraph();
            throw error instanceof Error ? error : new Error(String(error));
        }
    }, [emitLevel]);

    const start = useCallback((): Promise<void> => {
        if (startPromiseRef.current) return startPromiseRef.current;
        if (graphRef.current.started) return Promise.resolve();
        const pendingStart = beginCapture();
        startPromiseRef.current = pendingStart;
        void pendingStart.finally(() => {
            if (startPromiseRef.current === pendingStart) startPromiseRef.current = null;
        }).catch(() => undefined);
        return pendingStart;
    }, [beginCapture]);

    const stop = useCallback(async () => {
        const graph = graphRef.current;
        graphRef.current = emptyGraph();
        startPromiseRef.current = null;
        graph.cancelStart?.();
        graph.started = false;
        emitLevel(0);

        if (graph.processor) {
            try {
                graph.processor.onaudioprocess = null;
            } catch {
                // no-op
            }
        }
        safeDisconnect(graph.processor);
        safeDisconnect(graph.source);
        safeDisconnect(graph.gain);
        if (graph.stream) {
            graph.stream.getTracks().forEach((track) => {
                try {
                    track.stop();
                } catch {
                    // no-op
                }
            });
        }
        const pending = graph.pending;
        graph.pending = new Int16Array(0);
        if (pending.length > 0) {
            onPcmSegmentRef.current(int16ToBase64(pending));
        }

        if (graph.context) {
            try {
                await graph.context.close();
            } catch {
                // no-op
            }
        }

    }, [emitLevel]);

    useEffect(() => {
        return () => {
            void stop().catch((err) => {
                onErrorRef.current?.(err instanceof Error ? err : new Error(String(err)));
            });
        };
    }, [stop]);

    return useMemo(
        () => ({
            start,
            stop,
            subscribeLevel,
        }),
        [start, stop, subscribeLevel],
    );
}
