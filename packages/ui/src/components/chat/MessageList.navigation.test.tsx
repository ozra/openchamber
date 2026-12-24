import { expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Window } from 'happy-dom';
import { OpenCode } from '@opencode/client';
import { SyncProvider } from '@/sync/sync-context';
import type { MessageListHandle } from './MessageList';
import { KeepAlive } from '@/components/ui/KeepAlive';
import { ChatColumnSessionContext } from './chatColumnSession';
import { ChatFileActionContext } from './chatFileEditor/chatFileActionContext';
import { useChatTimelineScroll, type TimelineListHandle } from '@/hooks/useChatTimelineScroll';
import { I18nProvider } from '@/lib/i18n';
import { useUIStore } from '@/stores/useUIStore';
import { useChatQuoteHighlightStore, type ChatQuoteHighlightStore } from './hooks/chatQuoteHighlightStore';
import { ChatQuoteHighlightLayer } from './message/ChatQuoteHighlightLayer';
import type { ChatMessageEntry } from './lib/turns/types';
import { ThemeSystemProvider } from '@/contexts/ThemeSystemContext';
import { RuntimeAPIContext } from '@/contexts/runtimeAPIContext';
import type { RuntimeAPIs } from '@/lib/api/types';
import { TimelineRail } from './components/timelineRail/TimelineRail';
import { useSessionListRegistration } from './column/useSessionListRegistration';

const { default: MessageList } = await import('./MessageList');
const { MarkdownContent } = await import('./MarkdownRendererImpl');

test('navigation reaches real virtual rows from the rail and after prepending history', async () => {
    const dom = new Window({ url: 'https://app.test' });
    const frames = new Map<number, FrameRequestCallback>();
    let nextFrame = 0;
    const requestAnimationFrame = (callback: FrameRequestCallback) => { frames.set(++nextFrame, callback); return nextFrame; };
    const cancelAnimationFrame = (id: number) => { frames.delete(id); };
    class TestHighlight extends Set<Range> {
        priority = 0;
        constructor(...ranges: Range[]) { super(ranges); }
    }
    const highlights = new Map<string, TestHighlight>();
    Object.assign(dom, { requestAnimationFrame, cancelAnimationFrame, Highlight: TestHighlight });
    Object.defineProperties(dom.HTMLElement.prototype, {
        clientHeight: { configurable: true, get: () => 800 },
        clientWidth: { configurable: true, get: () => 800 },
        scrollHeight: { configurable: true, get: () => 1600 },
        offsetHeight: { configurable: true, get() { return this.classList.contains('oc-transcript-row') ? 100 : 0; } },
    });
    // The native list reads row geometry from the DOM. Happy DOM has no layout.
    dom.HTMLElement.prototype.getBoundingClientRect = function () {
        const scroller = this.closest('[data-transcript]');
        if (scroller && scroller !== this) {
            const rows = [...scroller.querySelectorAll('.oc-transcript-row')];
            const index = rows.findIndex((row) => row === this || row.contains(this) || this.contains(row));
            if (index >= 0) return new dom.DOMRect(0, index * 100 - scroller.scrollTop, 800, 100);
        }
        return new dom.DOMRect(0, 0, 800, 320);
    };
    const matchMedia = dom.matchMedia.bind(dom);
    dom.matchMedia = (query) => {
        const result = matchMedia(query);
        if (query.includes('prefers-reduced-motion')) Object.defineProperty(result, 'matches', { value: true });
        return result;
    };
    const values = {
        window: dom, document: dom.document, navigator: dom.navigator, HTMLElement: dom.HTMLElement, Element: dom.Element,
        HTMLAnchorElement: dom.HTMLAnchorElement,
        Node: dom.Node, NodeList: dom.NodeList, SVGElement: dom.SVGElement, WheelEvent: dom.WheelEvent, CustomEvent: dom.CustomEvent,
        localStorage: dom.localStorage, sessionStorage: dom.sessionStorage,
        getComputedStyle: dom.getComputedStyle.bind(dom), ResizeObserver: dom.ResizeObserver, IntersectionObserver: dom.IntersectionObserver, MutationObserver: dom.MutationObserver,
        requestAnimationFrame, cancelAnimationFrame, Highlight: TestHighlight,
        CSS: { highlights, escape: (value: string) => value }, IS_REACT_ACT_ENVIRONMENT: true,
    };
    const previous = Object.keys(values).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
    for (const [name, value] of Object.entries(values)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    const originalFetch = globalThis.fetch;
    let baselineRequests = 0;
    let signedIn = true;
    let activeCompaction: string | null = null;
    globalThis.fetch = (input) => {
        const url = input instanceof Request ? input.url : String(input);
        if (!url.endsWith('/api/instruction-viewer/quote-navigation')) return new Promise(() => {});
        baselineRequests++;
        if (baselineRequests === 1) return Promise.resolve(new Response(null, { status: 403 }));
        if (!signedIn) return Promise.resolve(new Response(null, { status: 401 }));
        return Promise.resolve(Response.json({
            status: 'ok', orderKnown: true,
            boundaries: { first: 'older-user', compactions: activeCompaction ? [activeCompaction] : [], active: activeCompaction },
            rows: [{ id: 'file', label: 'AGENTS.md', path: '/repo/AGENTS.md', text: '<img src="private"> test' }],
        }));
    };
    const sdk = OpenCode.make({ baseUrl: 'https://timeline.test', fetch: () => new Promise<Response>(() => {}) });
    const unavailable = (): never => { throw new Error('Quote navigation must not call runtime APIs'); };
    const runtime: RuntimeAPIs = {
        runtime: { platform: 'web', isDesktop: false, isVSCode: false },
        get terminal() { return unavailable(); }, get git() { return unavailable(); },
        get files() { return unavailable(); }, get settings() { return unavailable(); },
        get permissions() { return unavailable(); }, get notifications() { return unavailable(); },
        get sourceControl() { return unavailable(); },
    };
    const previousReasoning = useUIStore.getState().showReasoningTraces;
    const previousRailOpen = useUIStore.getState().isPromptNavigatorPanelOpen;
    const previousInstructions = useUIStore.getState().showInstructionHistory;
    useUIStore.setState({ showReasoningTraces: true, isPromptNavigatorPanelOpen: false });
    const turn = (prefix: string, created: number): ChatMessageEntry[] => {
        const userId = `${prefix}-user`;
        return [
            { info: { id: userId, sessionID: 'quote-navigation', role: 'user', time: { created } }, parts: [
                { id: `${prefix}-prompt`, sessionID: 'quote-navigation', messageID: userId, type: 'text', text: 'Check this.' },
            ] },
            // A turn folds from its second work item, so the quoted step has one before it.
            ...['prepare', 'source', 'answer'].map((kind, index): ChatMessageEntry => {
                const id = `${prefix}-${kind}`;
                return {
                    info: { id, sessionID: 'quote-navigation', role: 'assistant', agent: 'build', providerID: 'mock', modelID: 'mock', finish: kind === 'answer' ? 'stop' : 'tool-calls', time: { created: created + index + 1, completed: created + index + 2 } },
                    parts: [
                        ...(kind !== 'answer' ? [{ id: `${id}-reasoning`, sessionID: 'quote-navigation', messageID: id, type: 'reasoning' as const, text: 'Checking.', time: { start: created, end: created + 1 } }] : []),
                        { id: `${id}-text`, sessionID: 'quote-navigation', messageID: id, type: 'text', text: kind === 'source' ? `Earlier **${prefix} quoted text** here.` : kind === 'prepare' ? 'Preparing.' : 'Done.' },
                    ],
                };
            }),
        ];
    };
    const recent = turn('recent', 10);
    const older = turn('older', 1);
    let messages = recent;
    let store: ChatQuoteHighlightStore | undefined;
    let finishLoad: ((loaded: boolean) => void) | undefined;
    let selectedTurn: string | undefined;
    let mobile = false;
    const jumps: string[] = [];
    const edits: string[] = [];
    let edit: ((path: string) => void) | null = null;
    const ref = React.createRef<MessageListHandle>();
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host);
    function Harness() {
        const quoteStore = useChatQuoteHighlightStore();
        store = quoteStore;
        const [scrollNode, setScrollNode] = React.useState<HTMLElement | null>(null);
        const railScrollRef = React.useRef<HTMLDivElement | null>(null);
        const register = React.useCallback((list: TimelineListHandle | null) => {
            const node = list?.getScrollableNode() ?? null;
            railScrollRef.current = node instanceof window.HTMLDivElement ? node : null;
            setScrollNode(node);
        }, []);
        const { registerSessionList, railReady } = useSessionListRegistration('quote-navigation', register, railScrollRef);
        return <>
            <React.Activity mode="visible">
                <MessageList ref={ref} sessionKey="quote-navigation" messages={messages} isLoadingOlder={false} registerList={registerSessionList} scrollContainerProps={{ 'data-scrollbar': 'chat' }} />
            </React.Activity>
            {railReady && <TimelineRail key={String(mobile)} isMobile={mobile} listRef={ref} scrollRef={railScrollRef} activeTurnId="recent-user"
                onSelectTurn={(id) => { selectedTurn = id; jumps.push(id); }}
                onSelectMessage={({ messageId, partId }) => {
                    jumps.push(messageId);
                    expect(ref.current?.scrollToMessageId(messageId, { rail: { partId } })).toBe(true);
                }}
                canLoadEarlier={false} isLoadingOlder={false} onLoadEarlier={() => {}} />}
            <ChatQuoteHighlightLayer store={quoteStore} scrollNode={scrollNode}
                loadHistoryUntilMessage={async (id) => messages.some((message) => message.info.id === id) || new Promise<boolean>((resolve) => { finishLoad = resolve; })}
                scrollToMessage={async (id, options) => ref.current?.scrollToMessageId(id, options) ?? false} />
        </>;
    }
    const render = () => act(async () => {
        root.render(
            <RuntimeAPIContext.Provider value={runtime}>
                <ThemeSystemProvider>
                    <SyncProvider sdk={sdk} directory="/repo">
                        <I18nProvider>
                            <ChatColumnSessionContext.Provider value={{ sessionId: 'quote-navigation', directory: '/repo' }}>
                                <ChatFileActionContext.Provider value={edit}><Harness /></ChatFileActionContext.Provider>
                            </ChatColumnSessionContext.Provider>
                        </I18nProvider>
                    </SyncProvider>
                </ThemeSystemProvider>
            </RuntimeAPIContext.Provider>,
        );
    });
    const flush = async () => {
        await act(async () => {
            await new Promise<void>((resolve) => dom.setTimeout(resolve, 0));
            const pending = [...frames.values()]; frames.clear();
            pending.forEach((callback) => callback(0));
        });
    };
    const reveal = (prefix: string) => act(async () => {
        store?.reveal(`${prefix}-source`, { text: `${prefix} quoted text`, prefix: '', suffix: '', start: 0 });
    });
    const expectHighlight = async (prefix: string) => {
        for (let index = 0; index < 30 && !highlights.has('oc-chat-quote'); index += 1) await flush();
        const source = host.querySelector(`[data-message-id="${prefix}-source"]`);
        expect(source).not.toBeNull();
        expect(source?.textContent).toContain(`${prefix} quoted text`);
        expect([...highlights.get('oc-chat-quote') ?? []].map((range) => range.toString())).toEqual([`${prefix} quoted text`]);
    };
    try {
        await render();
        for (let index = 0; index < 5; index += 1) await flush();
        const rail = host.querySelector('[role="listbox"]');
        if (!rail) throw new Error('Missing timeline rail');
        const scroller = host.querySelector<HTMLElement>('[data-scrollbar="chat"]');
        if (!scroller) throw new Error('Missing transcript scroller');
        let forwardedWheel = 0;
        scroller.addEventListener('wheel', (event) => { forwardedWheel = event.deltaY; }, { once: true });
        await act(async () => rail.dispatchEvent(new window.WheelEvent('wheel', { deltaY: 40, cancelable: true })));
        expect(forwardedWheel).toBe(40);
        await act(async () => useUIStore.getState().setPromptNavigatorPanelOpen(true));
        expect(document.activeElement === rail).toBe(true);
        expect(rail.querySelector('[aria-selected="true"]')?.getAttribute('aria-label')).toContain('Check this.');
        await act(async () => rail.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
        expect(selectedTurn).toBe('recent-user');
        expect(useUIStore.getState().isPromptNavigatorPanelOpen).toBe(false);
        expect(host.querySelector('[data-message-id="recent-source"]')).toBeNull();
        await reveal('recent');
        await expectHighlight('recent');
        highlights.clear();
        await reveal('older');
        expect(finishLoad).toBeDefined();
        messages = [...older, ...recent];
        await render();
        for (let index = 0; index < 5; index += 1) await flush();
        expect(host.querySelector('[data-message-id="older-source"]')).toBeNull();
        await act(async () => finishLoad?.(true));
        await expectHighlight('older');
        expect(baselineRequests).toBe(0);
        await act(async () => useUIStore.setState({ showInstructionHistory: true }));
        for (let index = 0; index < 5; index += 1) await flush();
        expect(baselineRequests).toBe(1);
        const failure = () => ref.current?.getTimelineLayout?.()?.entries[0];
        expect(failure()).toMatchObject({ message: { info: { description: 'Access to instruction history denied' } } });
        await act(async () => window.dispatchEvent(new window.CustomEvent('openchamber:settings-synced', {
            detail: { settings: { showInstructionHistory: true } },
        })));
        for (let index = 0; index < 5; index += 1) await flush();
        expect(baselineRequests).toBe(2);
        const target = 'baseline:quote-navigation:file';
        const entries = ref.current?.getTimelineLayout?.()?.entries;
        expect(entries?.slice(0, 3).map(entry => entry.kind === 'ungrouped' && entry.message.info.id))
            .toEqual(['baseline:quote-navigation', 'reconstruction:quote-navigation', target]);
        const desktopWidth = Number.parseFloat(rail.querySelector<HTMLElement>('[role="option"]')!.style.width);
        mobile = true;
        await render();
        for (let index = 0; index < 5; index += 1) await flush();
        const track = host.querySelector<HTMLElement>('[role="listbox"]')!;
        const instruction = track.querySelector<HTMLElement>('[aria-label*="AGENTS.md"]')!;
        const prompt = track.querySelector<HTMLElement>('[aria-current="true"]')!;
        expect(Number.parseFloat(instruction.style.width)).toBeLessThan(desktopWidth);
        await act(async () => useUIStore.getState().setPromptNavigatorPanelOpen(true));
        expect(track.textContent).toBe('');
        const pointer = (type: string, mark: HTMLElement) => act(async () => {
            track.dispatchEvent(new window.PointerEvent(type, {
                bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 1, isPrimary: true,
                clientX: Number.parseFloat(mark.style.insetInlineStart) + 1,
                clientY: Number.parseFloat(mark.style.top) + 1,
            }));
        });
        jumps.length = 0;
        await pointer('pointerdown', instruction);
        await pointer('pointerup', instruction);
        await pointer('pointermove', prompt);
        expect(jumps).toEqual([target]);
        for (let index = 0; index < 5; index += 1) await flush();
        const notice = (id: string) => host.querySelector<HTMLElement>(`[data-reasoning-block-id="notice:${id}"]`);
        const details = notice(target);
        const summary = details?.querySelector<HTMLElement>('[role="button"][aria-expanded]');
        if (!details || !summary) throw new Error('Missing instruction disclosure');
        expect(summary.textContent).toContain('AGENTS.md');
        expect(summary.textContent).toContain('≈6 tokens');
        expect(summary.textContent).not.toContain('private');
        const header = notice('baseline:quote-navigation');
        expect(header?.textContent).toContain('≈6 tokens');
        expect(header?.querySelector('[aria-expanded]')).toBeNull();
        expect(details.querySelector('button[aria-label^="Edit current file"]')).toBeNull();
        edit = path => edits.push(path);
        await render();
        const action = details.querySelector<HTMLButtonElement>('button[aria-label="Edit current file: /repo/AGENTS.md"]');
        if (!action) throw new Error('Missing instruction edit action');
        await act(async () => action.click());
        expect(edits).toEqual(['/repo/AGENTS.md']);
        edit = null;
        await render();
        expect(details.querySelector('button[aria-label^="Edit current file"]')).toBeNull();
        expect(summary.getAttribute('aria-expanded')).toBe('true');
        for (let index = 0; index < 30 && !details.querySelector('pre'); index += 1) await flush();
        expect(summary.getAttribute('aria-expanded')).toBe('true');
        expect(details.querySelector('pre')?.textContent?.trim()).toBe('<img src="private"> test');
        expect(details.querySelector('img')).toBeNull();
        await pointer('pointerdown', prompt);
        await pointer('pointermove', instruction);
        await pointer('pointermove', instruction);
        await pointer('pointercancel', instruction);
        await pointer('pointermove', prompt);
        expect(jumps).toEqual([target, 'recent-user', target]);
        expect(track.textContent).toBe('');
        activeCompaction = 'compact';
        messages = [...older, {
            info: { id: activeCompaction, sessionID: 'quote-navigation', role: 'compaction', status: 'completed', reason: 'auto', time: { created: 8 }, summary: 'Earlier turns' },
            parts: [],
        }, ...recent];
        await render();
        for (let index = 0; index < 6; index += 1) await flush();
        const afterCompaction = 'baseline:quote-navigation:compact:file';
        expect(ref.current?.hasMessageRow(target)).toBe(false);
        expect(ref.current?.hasMessageRow('missing:quote-navigation:start')).toBe(true);
        expect(ref.current?.hasMessageRow(afterCompaction)).toBe(true);
        await act(async () => { expect(ref.current?.scrollToMessageId(afterCompaction)).toBe(true); });
        for (let index = 0; index < 5; index += 1) await flush();
        expect(notice(afterCompaction)?.textContent).toContain('AGENTS.md');
        expect(notice('baseline:quote-navigation:compact')?.textContent).toContain('≈6 tokens');
        const grouped = turn('grouped', 20);
        const source = grouped[2];
        source.parts = source.parts.map(part => part.type === 'reasoning' ? { ...part, text: 'Choosing fixtures.' } : part);
        source.parts.push(...['README.md', 'AGENTS.md'].map((path, i) => ({
            id: `read${i}`, callID: `read${i}`, sessionID: 'quote-navigation', messageID: source.info.id,
            type: 'tool' as const, tool: 'read', state: { status: 'completed' as const, input: { path: `nested/${path}` },
                output: 'Use local fixtures.', time: { start: 22, end: 23 } },
        })));
        source.parts.push({
            id: 'shell1', callID: 'shell1', sessionID: 'quote-navigation', messageID: source.info.id,
            type: 'tool', tool: 'shell', state: { status: 'completed', input: { command: 'echo fixtures' },
                output: 'fixtures', time: { start: 22, end: 23 } },
        });
        grouped.splice(3, 0, {
            info: { id: 'report1', sessionID: 'quote-navigation', role: 'synthetic', time: { created: 23 },
                text: '<openchamber-session sessionID="ses_child" state="completed" title="Fixture report">\nReported result\n</openchamber-session>',
                description: 'Fixture report',
                metadata: { source: 'openchamber-session', sessionID: 'ses_child', state: 'completed', title: 'Fixture report' } },
            parts: [],
        });
        messages = [...messages, ...grouped];
        mobile = false;
        await render();
        for (let index = 0; index < 6; index += 1) await flush();
        const desktop = host.querySelector<HTMLElement>('[role="listbox"]')!;
        const readId = 'grouped-source:read:read1';
        await act(async () => scroller.dispatchEvent(new window.Event('scroll')));
        await flush();
        expect(notice(readId) === null).toBe(true);
        const select = async (label: string) => {
            const mark = desktop.querySelector<HTMLElement>(`[aria-label*="${label}"]`);
            if (!mark) throw new Error(`Missing rail span: ${label}`);
            await act(async () => desktop.dispatchEvent(new window.MouseEvent('click', {
                bubbles: true, clientX: Number.parseFloat(mark.style.insetInlineStart) + 1,
                clientY: Number.parseFloat(mark.style.top) + 1,
            })));
            for (let i = 0; i < 10; i++) await flush();
            return host.querySelector<HTMLElement>('[data-rail-flash]');
        };
        const flashed = await select('Read during session');
        expect(flashed).not.toBeNull();
        expect(flashed === notice(readId)).toBe(true);
        expect(flashed?.querySelector('[aria-expanded]')?.getAttribute('aria-expanded')).toBe('true');
        expect(flashed?.querySelector('pre')?.textContent).toContain('Use local fixtures.');
        expect((await select('openchamber-session-report'))?.textContent).toContain('Fixture report');
        expect(host.textContent).not.toContain('nested/README.md');
        expect((await select('read: nested/README.md'))?.textContent).toContain('README.md');
        expect((await select('read: nested/AGENTS.md'))?.textContent).toContain('AGENTS.md');
        expect((await select('Choosing fixtures.'))?.querySelector('[aria-expanded]')?.getAttribute('aria-expanded')).toBe('true');
        expect(Boolean((await select('echo fixtures'))?.querySelector('[aria-hidden="false"]'))).toBe(true);
        expect((await select('grouped quoted text'))?.textContent).toContain('grouped quoted text');
        messages = messages.slice(0, -grouped.length);
        await render();
        await act(async () => useUIStore.setState({ showInstructionHistory: false }));
        expect(host.textContent).not.toContain('AGENTS.md');
        signedIn = false;
        await act(async () => useUIStore.setState({ showInstructionHistory: true }));
        expect(failure()).toMatchObject({ message: { info: { description: 'Sign in to view instruction history' } } });
    } finally {
        await act(async () => root.unmount());
        useUIStore.setState({ showReasoningTraces: previousReasoning, isPromptNavigatorPanelOpen: previousRailOpen, showInstructionHistory: previousInstructions });
        globalThis.fetch = originalFetch;
        for (const [name, descriptor] of previous) {
            if (descriptor) Object.defineProperty(globalThis, name, descriptor);
            else Reflect.deleteProperty(globalThis, name);
        }
        await dom.happyDOM.close();
    }
});

test('retains real lists and Markdown while reconnecting only the selected scroller', async () => {
    const dom = new Window({ url: 'https://app.test' });
    const values = {
        window: dom,
        document: dom.document,
        navigator: dom.navigator,
        HTMLElement: dom.HTMLElement,
        Element: dom.Element,
        Node: dom.Node,
        localStorage: dom.localStorage,
        sessionStorage: dom.sessionStorage,
        getComputedStyle: dom.getComputedStyle.bind(dom),
        ResizeObserver: dom.ResizeObserver,
        IntersectionObserver: dom.IntersectionObserver,
        MutationObserver: dom.MutationObserver,
        requestAnimationFrame: dom.requestAnimationFrame.bind(dom),
        cancelAnimationFrame: dom.cancelAnimationFrame.bind(dom),
        IS_REACT_ACT_ENVIRONMENT: true,
    };
    const previous = Object.keys(values).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
    for (const [name, value] of Object.entries(values)) {
        Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    }
    const originalFetch = globalThis.fetch;
    globalThis.fetch = () => new Promise(() => {});
    const sdk = OpenCode.make({
        baseUrl: 'https://timeline.test',
        fetch: () => new Promise<Response>(() => {}),
    });
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    const messages: [] = [];
    let selectedScrollRef: React.RefObject<HTMLDivElement | null> = { current: null };
    let lateDetach: (() => void) | undefined;

    function Harness({ name, text }: { name: string; text: string }) {
        const ref = React.useRef<MessageListHandle | null>(null);
        const scroll = useChatTimelineScroll({
            currentSessionId: name,
            currentSessionKey: name,
            composerOverlayHeight: 0,
            messageListRef: ref,
            sessionIsWorking: false,
        });
        const { registerList } = scroll;
        const register = React.useCallback((list: TimelineListHandle | null) => {
            registerList(list, name);
        }, [name, registerList]);
        React.useLayoutEffect(() => {
            selectedScrollRef = scroll.scrollRef;
            if (name === 'A') lateDetach = () => register(null);
        });
        return (
            <KeepAlive cacheKey={name} capacity={4}>
                <ChatColumnSessionContext.Provider value={{ sessionId: name, directory: '/repo' }}>
                    <MessageList
                        ref={ref}
                        sessionKey={name}
                        directory="/repo"
                        messages={messages}
                        isLoadingOlder={false}
                        registerList={register}
                        listFooter={(
                            <div data-session={name}>
                                <input defaultValue={name} />
                                <MarkdownContent content={text} purpose="copy" enableFileReferences={false} />
                            </div>
                        )}
                        scrollContainerProps={{ 'data-scrollbar': 'chat' }}
                    />
                </ChatColumnSessionContext.Provider>
            </KeepAlive>
        );
    }
    const render = (name: string, text = `**${name}**`) => act(async () => {
        root.render(
            <SyncProvider sdk={sdk} directory="/repo">
                <I18nProvider><Harness name={name} text={text} /></I18nProvider>
            </SyncProvider>,
        );
    });

    try {
        await render('A');
        const a = host.querySelector('[data-session="A"]');
        const markdown = a?.querySelector('[data-markdown-content]');
        const input = a?.querySelector('input');
        if (!input || !selectedScrollRef.current || !markdown) throw new Error('Missing initial list');
        input.value = 'kept';
        const firstScroller = selectedScrollRef.current;

        await render('B');
        const secondScroller = selectedScrollRef.current;
        expect(secondScroller).not.toBeNull();
        expect(secondScroller).not.toBe(firstScroller);
        await act(async () => lateDetach?.());
        expect(selectedScrollRef.current).toBe(secondScroller);

        await render('A', '**updated**');
        expect(selectedScrollRef.current).toBe(firstScroller);
        expect(host.querySelector('[data-session="A"]')).toBe(a);
        expect(a?.querySelector('[data-markdown-content]')).toBe(markdown);
        expect(markdown.textContent).toContain('updated');
        expect(input.value).toBe('kept');

        for (const name of ['C', 'D', 'E']) {
            await render(name);
        }
        expect(host.querySelectorAll('[data-scrollbar="chat"]').length).toBe(4);
        expect(host.querySelector('[data-session="B"]')).toBeNull();
        expect(a?.isConnected).toBe(true);

        await render('A', '**refreshed**');
        expect(host.querySelector('[data-session="A"]')).toBe(a);
        expect(markdown.textContent).toContain('refreshed');
    } finally {
        await act(async () => root.unmount());
        globalThis.fetch = originalFetch;
        for (const [name, descriptor] of previous) {
            if (descriptor) Object.defineProperty(globalThis, name, descriptor);
            else Reflect.deleteProperty(globalThis, name);
        }
        await dom.happyDOM.close();
    }
});

test('owns one anchor hold and removes its frame and input listeners on hide', async () => {
    const dom = new Window({ url: 'https://app.test' });
    const frames = new Map<number, FrameRequestCallback>();
    let nextFrame = 0;
    const requestAnimationFrame = (callback: FrameRequestCallback) => { frames.set(++nextFrame, callback); return nextFrame; };
    const cancelAnimationFrame = (id: number) => { frames.delete(id); };
    Object.assign(dom, { requestAnimationFrame, cancelAnimationFrame });
    const values = {
        window: dom, document: dom.document, navigator: dom.navigator, HTMLElement: dom.HTMLElement, Element: dom.Element,
        Node: dom.Node, localStorage: dom.localStorage, sessionStorage: dom.sessionStorage,
        getComputedStyle: dom.getComputedStyle.bind(dom), ResizeObserver: dom.ResizeObserver, IntersectionObserver: dom.IntersectionObserver, MutationObserver: dom.MutationObserver,
        requestAnimationFrame, cancelAnimationFrame, IS_REACT_ACT_ENVIRONMENT: true,
    };
    const previous = Object.keys(values).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
    for (const [name, value] of Object.entries(values)) Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
    const originalFetch = globalThis.fetch;
    globalThis.fetch = () => new Promise(() => {});
    const sdk = OpenCode.make({ baseUrl: 'https://timeline.test', fetch: () => new Promise<Response>(() => {}) });
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host);
    const ref = React.createRef<MessageListHandle>();
    const messages: [] = [];
    const render = (mode: 'visible' | 'hidden') => root.render(
        <SyncProvider sdk={sdk} directory="/repo">
            <I18nProvider>
                <React.Activity mode={mode}>
                    <MessageList
                        ref={ref}
                        sessionKey="navigation"
                        messages={messages}
                        isLoadingOlder={false}
                        scrollContainerProps={{ 'data-scrollbar': 'chat' }}
                    />
                </React.Activity>
            </I18nProvider>
        </SyncProvider>,
    );
    try {
        await act(async () => render('visible'));
        const container = host.querySelector<HTMLElement>('[data-scrollbar="chat"]');
        if (!container || !ref.current) throw new Error('Missing timeline');
        const target = document.createElement('div');
        target.dataset.messageId = 'target';
        target.getBoundingClientRect = () => new dom.DOMRect(0, 100, 100, 100);
        container.append(target);
        const listeners = new Set<EventListenerOrEventListenerObject>();
        const add = container.addEventListener.bind(container);
        const remove = container.removeEventListener.bind(container);
        container.addEventListener = (type: string, callback: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) => {
            if (type === 'wheel' || type === 'touchstart') listeners.add(callback);
            add(type, callback, options);
        };
        container.removeEventListener = (type: string, callback: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions) => {
            if (type === 'wheel' || type === 'touchstart') listeners.delete(callback);
            remove(type, callback, options);
        };
        const baseline = frames.size;
        const existingFrames = new Set(frames.keys());
        ref.current.holdViewportAnchor({ messageId: 'target', offsetTop: 20 });
        expect(listeners.size).toBe(1);
        const stale = [...frames].filter(([id]) => !existingFrames.has(id)).map(([, callback]) => callback);
        [...frames].forEach(([id, callback]) => {
            if (existingFrames.has(id)) return;
            frames.delete(id);
            callback(0);
        });
        expect(container.scrollTop).toBe(80);
        ref.current.holdViewportAnchor({ messageId: 'target', offsetTop: 30 });
        expect(listeners.size).toBe(1);
        expect(frames.size).toBe(baseline + 1);
        await act(async () => render('hidden'));
        expect(listeners.size).toBe(0);
        const before = container.scrollTop;
        // Even a callback already handed to the host cannot move hidden DOM.
        for (const callback of stale) callback(0);
        expect(container.scrollTop).toBe(before);
        await act(async () => render('visible'));
        const reconnectedListeners = listeners.size;
        const reconnectedFrames = new Set(frames.keys());
        ref.current?.holdViewportAnchor({ messageId: 'target', offsetTop: 20 });
        expect(listeners.size).toBe(reconnectedListeners + 1);
        const beforeReconnectStep = container.scrollTop;
        const pending = [...frames].filter(([id]) => !reconnectedFrames.has(id));
        for (const [id, callback] of pending) { frames.delete(id); callback(0); }
        expect(container.scrollTop).toBe(beforeReconnectStep + 80);
        container.dispatchEvent(new window.Event('wheel'));
        expect(listeners.size).toBe(reconnectedListeners);
    } finally {
        await act(async () => root.unmount());
        globalThis.fetch = originalFetch;
        for (const [name, descriptor] of previous) {
            if (descriptor) Object.defineProperty(globalThis, name, descriptor);
            else Reflect.deleteProperty(globalThis, name);
        }
        await dom.happyDOM.close();
    }
});
