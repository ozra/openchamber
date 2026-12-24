import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import { installHookTestDom } from '@/components/session/sidebar/test-utils/testDom';
import { resolveWorkDraftComposerKey } from '@/components/chat/composer/input/composerDraftIdentity';
import { useComposerInlineContext } from '@/components/chat/composer/input/useComposerInlineContext';
import { createChatDraftIdentity } from '@/lib/chatDraftPersistence';
import { getRuntimeKey } from '@/lib/runtime-switch';
import { useInlineCommentDraftStore } from '@/stores/useInlineCommentDraftStore';
import { useInputStore } from '@/sync/input-store';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { readComposerAttachmentTarget, readComposerDraftTarget, useComposerDraftTarget } from './useComposerAddress';

const mounted: Array<() => void> = [];

const renderInlineTarget = (directory: string | null) => {
    const dom = installHookTestDom();
    const root = createRoot(dom.container);
    let lastTarget: ReturnType<typeof useComposerDraftTarget> = null;

    function Probe() {
        lastTarget = useComposerDraftTarget(directory);
        return null;
    }

    act(() => { root.render(React.createElement(Probe)); });
    const teardown = () => {
        act(() => { root.unmount(); });
        dom.restore();
    };
    mounted.push(teardown);
    return { target: () => lastTarget, teardown };
};

beforeEach(() => {
    useInputStore.setState({ composerAddress: null });
    useSessionUIStore.setState({ currentSessionId: 'ses_parent' });
});

afterEach(() => {
    while (mounted.length > 0) mounted.pop()?.();
    useInputStore.setState({ composerAddress: null });
});

describe('composer address', () => {
    test('a second mobile draft in the same project leaves the first file comment unsent', () => {
        const dom = installHookTestDom();
        const root = createRoot(dom.container);
        const previous = useSessionUIStore.getState().newSessionDraft;
        const location = Object.getOwnPropertyDescriptor(window, 'location');
        Object.defineProperty(window, 'location', { configurable: true, value: new URL('http://localhost/mobile.html') });
        window.__OPENCHAMBER_SURFACE__ = 'mobile';
        mounted.push(() => {
            act(() => root.unmount());
            delete window.__OPENCHAMBER_SURFACE__;
            if (location) Object.defineProperty(window, 'location', location);
            else Reflect.deleteProperty(window, 'location');
            useSessionUIStore.setState({ newSessionDraft: previous });
            dom.restore();
        });
        const select = (workDraftId: string) => useSessionUIStore.setState({
            currentSessionId: null,
            newSessionDraft: { ...previous, open: true, target: 'project', directoryOverride: '/repo', workDraftId },
        });
        let context!: ReturnType<typeof useComposerInlineContext>;
        function Composer() {
            const draft = useSessionUIStore((state) => state.newSessionDraft);
            context = useComposerInlineContext({
                column: { columnPinned: false }, preferences: { isMobile: true },
                sessionScope: {
                    isBtwActive: false, btwComposerSessionId: null, currentSessionId: null, newSessionDraftOpen: true,
                    currentDirectory: '/repo', currentSessionDirectoryForSync: null, attachedFiles: [], activeRuntimeKey: getRuntimeKey(),
                    chatDraftIdentity: createChatDraftIdentity(getRuntimeKey(), '/repo', resolveWorkDraftComposerKey(draft)),
                },
            });
            return null;
        }
        select('first');
        const fallback = readComposerDraftTarget('/repo');
        act(() => root.render(React.createElement(Composer)));
        const first = readComposerDraftTarget('/repo');
        if (!first) throw new Error('Missing file comment target');
        expect(first).toEqual(fallback);
        act(() => {
            useInlineCommentDraftStore.getState().addDraft(first, {
                source: 'file', fileLabel: 'index.ts', startLine: 1, endLine: 1,
                code: 'run()', language: 'ts', text: 'Check the result',
            });
        });
        expect(context.hasDrafts).toBe(true);
        act(() => select('second'));
        const second = context.inlineDraftTarget;
        if (!second) throw new Error('Missing second draft');
        act(() => { expect(context.consumeDrafts(second)).toEqual([]); });
        act(() => select('first'));
        expect(context.inlineDraftTarget).toEqual(first);
        act(() => { expect(context.consumeDrafts(first).map((comment) => comment.text)).toEqual(['Check the result']); });
    });

    test('falls back to the open session while no composer publishes one', () => {
        const probe = renderInlineTarget('/repo');
        expect(probe.target()).toEqual({ directory: '/repo', sessionKey: 'ses_parent' });
        expect(readComposerDraftTarget('/repo')).toEqual({ directory: '/repo', sessionKey: 'ses_parent' });
        expect(readComposerAttachmentTarget()).toBeNull();
    });

    test('takes the address the composer published, a /btw fork included', () => {
        const probe = renderInlineTarget('/repo');
        const fork = { directory: '/repo', sessionKey: 'ses_fork' };
        const attachments = createChatDraftIdentity(getRuntimeKey(), '/repo', 'ses_fork');

        act(() => { useInputStore.getState().setComposerAddress({ inline: fork, attachments }); });

        expect(probe.target()).toBe(fork);
        expect(readComposerDraftTarget('/repo')).toBe(fork);
        expect(readComposerAttachmentTarget()).toBe(attachments);
    });

    test('has nothing to file into without a session or a published target', () => {
        useSessionUIStore.setState({ currentSessionId: null });
        const probe = renderInlineTarget('/repo');
        expect(probe.target()).toBeNull();
        expect(readComposerDraftTarget('/repo')).toBeNull();
    });
});
