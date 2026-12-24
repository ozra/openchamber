import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import { usePendingDraftDictation } from '@/hooks/usePendingDraftDictation';
import { readChatDraft, readChatDraftClaimingFolderDraft, writeChatDraft } from '@/lib/chatDraftPersistence';
import { I18nProvider } from '@/lib/i18n';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useUIStore } from '@/stores/useUIStore';
import { useInputStore } from '@/sync/input-store';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useQuickSessionLaunch } from './useQuickSessionLaunch';

test('quick sessions keep folder text separate and address focus and recording to successive drafts', async () => {
  const browser = new Window({ url: 'http://localhost/' });
  const globals = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({
    window: browser, document: browser.document, navigator: browser.navigator, HTMLElement: browser.HTMLElement,
    Node: browser.Node, Element: browser.Element, Event: browser.Event, CustomEvent: browser.CustomEvent,
    IS_REACT_ACT_ENVIRONMENT: true,
  })) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const projects = useProjectsStore.getState();
  const sessions = useSessionUIStore.getState();
  const ui = useUIStore.getState();
  const input = useInputStore.getState();
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  const folder = { runtimeKey: 'runtime', directory: '/ideas', sessionId: null };
  writeChatDraft(folder, 'keep this', []);
  useProjectsStore.setState({
    projects: [{ id: 'other', path: '/other' }, { id: 'ideas', path: '/ideas' }],
    activeProjectId: 'ideas', hasServerSnapshot: true,
  });
  useSessionUIStore.getState().openNewSessionDraft({ selectedProjectId: 'other' });
  const recordings: number[] = [];
  let launch: ReturnType<typeof useQuickSessionLaunch>;
  function Probe() {
    launch = useQuickSessionLaunch();
    const { draftId } = useSessionUIStore((state) => state.newSessionDraft);
    usePendingDraftDictation({ draftId, enabled: true, start: () => recordings.push(draftId) });
    return (
      <form data-mobile-draft-id={draftId}>
        <span data-composer-dictation hidden />
        <div data-chat-input="true"><div className="cm-content" tabIndex={0} /></div>
      </form>
    );
  }
  try {
    await act(async () => root.render(<I18nProvider><Probe /></I18nProvider>));
    await act(async () => launch('ideas', 'type'));
    const typed = useSessionUIStore.getState().newSessionDraft;
    expect(typed.selectedProjectId).toBe('ideas');
    expect(typed.directoryOverride).toBe('/ideas');
    expect(document.activeElement?.className).toBe('cm-content');
    const identity = { ...folder, sessionId: `draft:${typed.workDraftId}` };
    expect(readChatDraftClaimingFolderDraft(identity).text).toBe('');
    writeChatDraft(identity, 'new thought', []);
    await act(async () => launch('gone', 'dictate'));
    expect(useSessionUIStore.getState().newSessionDraft).toBe(typed);
    expect(recordings).toEqual([]);
    useUIStore.getState().setRunOverviewKey('run');
    await act(async () => launch('ideas', 'dictate'));
    expect(useUIStore.getState().runOverviewKey).toBeNull();
    const spoken = useSessionUIStore.getState().newSessionDraft;
    expect(spoken.workDraftId).not.toBe(typed.workDraftId);
    expect(recordings).toEqual([spoken.draftId]);
    const actions = document.createElement('div');
    actions.dataset.dictationActions = '';
    document.body.append(actions);
    await act(async () => launch('ideas', 'type'));
    expect(useSessionUIStore.getState().newSessionDraft).toBe(spoken);
    expect(document.activeElement?.className).not.toBe('cm-content');
    expect(useInputStore.getState().pendingDraftSubmit).toBeNull();
    expect(readChatDraft(identity).text).toBe('new thought');
    expect(readChatDraft(folder).text).toBe('keep this');
  } finally {
    await act(async () => root.unmount());
    useProjectsStore.setState(projects, true);
    useSessionUIStore.setState(sessions, true);
    useUIStore.setState(ui, true);
    useInputStore.setState(input, true);
    await browser.happyDOM.close();
    for (const [key, descriptor] of globals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
