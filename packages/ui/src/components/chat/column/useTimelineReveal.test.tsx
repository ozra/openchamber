import { afterEach, beforeEach, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Window } from 'happy-dom';
import { rememberSessionScrollPosition } from '../lib/scroll/sessionScrollMemory';
import { createTimelineRevealGate, type TimelineRevealGate } from '../timelineRevealGate';
import { useTimelineReveal } from './useTimelineReveal';

const sessionKey = 'fixture-session';
const records = [{}];
const descriptors = new Map<string, PropertyDescriptor | undefined>();
let dom: Window;
let host: HTMLDivElement;
let root: Root;
let scroller: HTMLDivElement;
let frames: Map<number, FrameRequestCallback>;

function Transcript({ gate, keyScope, activeRecords, node }: {
    gate: TimelineRevealGate;
    keyScope: string;
    activeRecords: readonly unknown[];
    node: HTMLDivElement;
}) {
    const ref = React.useRef<HTMLDivElement>(null);
    useTimelineReveal({
        timelineRootRef: ref,
        scrollRef: { current: node },
        revealGate: gate,
        showingTranscript: true,
        endPinningReleased: false,
        sessionId: keyScope,
        sessionKey: keyScope,
        reusableRecords: activeRecords,
    });
    return <div ref={ref} />;
}

const show = (keyScope: string, activeRecords = records, gate = createTimelineRevealGate()) =>
    act(async () => root.render(<Transcript gate={gate} keyScope={keyScope} activeRecords={activeRecords} node={scroller} />));
const pending = () => host.firstElementChild?.getAttribute('data-timeline-reveal');

const settle = async () => {
    for (let index = 0; index < 3; index += 1) {
        const scheduled = [...frames.values()];
        frames.clear();
        await act(async () => { for (const callback of scheduled) callback(performance.now()); });
    }
};

const leaveSettledTranscript = async () => {
    await show(sessionKey);
    expect(pending()).toBe('pending');
    await settle();
    expect(pending()).toBeNull();
    await show('other-session', []);
};

beforeEach(() => {
    dom = new Window({ url: 'https://app.test' });
    frames = new Map();
    let frameId = 0;
    Object.assign(dom, {
        requestAnimationFrame: (callback: FrameRequestCallback) => {
            frames.set(++frameId, callback);
            return frameId;
        },
        cancelAnimationFrame: (id: number) => { frames.delete(id); },
    });
    for (const [name, value] of Object.entries({
        window: dom,
        document: dom.document,
        IS_REACT_ACT_ENVIRONMENT: true,
    })) {
        descriptors.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
        Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    }
    host = document.createElement('div');
    scroller = document.createElement('div');
    Object.defineProperties(scroller, {
        scrollHeight: { value: 1000 },
        clientHeight: { value: 500 },
        clientWidth: { value: 600 },
    });
    scroller.scrollTop = 500;
    document.body.append(host, scroller);
    root = createRoot(host);
});

afterEach(async () => {
    await act(async () => root.unmount());
    rememberSessionScrollPosition(sessionKey, null);
    for (const [name, descriptor] of descriptors) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
    }
    descriptors.clear();
    await dom.happyDOM.close();
});

test('a settled retained transcript at the end paints as soon as the reveal gate releases', async () => {
    scroller.innerHTML = '<img hidden alt="">';
    await leaveSettledTranscript();
    const gate = createTimelineRevealGate();
    const release = gate.hold();
    await show(sessionKey, records, gate);
    expect(pending()).toBe('pending');
    release?.();
    expect(pending()).toBeNull();
});

for (const change of ['changed records', 'saved position', 'embedded page', 'media placeholder', 'diagram source', 'different end']) {
    test(`retains the settling wait for a retained transcript with ${change}`, async () => {
        await leaveSettledTranscript();
        if (change === 'saved position') rememberSessionScrollPosition(sessionKey, { messageId: 'earlier', offsetTop: 10 });
        if (change === 'embedded page') scroller.appendChild(document.createElement('iframe'));
        if (change === 'media placeholder') scroller.innerHTML = '<span data-oc-media-source="image.png">image.png</span>';
        if (change === 'diagram source') scroller.innerHTML = '<div data-mermaid-render="ascii"><pre>flowchart</pre></div>';
        if (change === 'different end') scroller.scrollTop = 375;
        await show(sessionKey, change === 'changed records' ? [...records] : records);
        expect(pending()).toBe('pending');
        await settle();
        expect(pending()).toBeNull();
    });
}
