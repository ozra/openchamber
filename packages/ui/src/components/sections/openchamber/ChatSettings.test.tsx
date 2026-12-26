import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import type { Root } from 'react-dom/client';
import { z } from 'zod';

import { I18nProvider } from '@/lib/i18n';
import type { I18nKey } from '@/lib/i18n/store';
import { buildSettingsSearchResults } from '@/lib/settings/search';
import { createInitialUIState } from '@/stores/ui/initialState';
import { useUIStore } from '@/stores/useUIStore';

import { ChatSettings } from './ChatSettings';
import { chatSettingsTabForSearchTarget, useChatSettingsTabStore } from './chatSettingsTabs';

const runtimeCtx = {
  isVSCode: false,
  isWeb: true,
  isDesktop: false,
  isMobile: false,
  isDesktopLocalOrigin: false,
  isMac: false,
  isWindows: false,
  isLinux: false,
  routingAvailable: false,
  enterpriseMode: false,
  jevBlockedByEnterprise: false, accountsAvailable: false,
};

describe('ChatSettings', () => {
  let windowInstance: Window;
  let host: HTMLDivElement;
  let root: Root;
  let initialLargeTextPasteBehavior: ReturnType<typeof useUIStore.getState>['largeTextPasteBehavior'];
  let initialSelectionQuickReplies: ReturnType<typeof useUIStore.getState>['selectionQuickReplies'];
  let globalDescriptors: Map<string, PropertyDescriptor | undefined>;

  // The tab strip measures itself, so it needs ResizeObserver too.
  const globalNames = ['window', 'document', 'HTMLElement', 'Element', 'Node', 'Event', 'ResizeObserver', 'localStorage', 'sessionStorage', 'IS_REACT_ACT_ENVIRONMENT'];

  beforeEach(async () => {
    windowInstance = new Window();
    initialLargeTextPasteBehavior = useUIStore.getState().largeTextPasteBehavior;
    initialSelectionQuickReplies = useUIStore.getState().selectionQuickReplies;
    globalDescriptors = new Map(globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
    Object.assign(globalThis, {
      window: windowInstance,
      document: windowInstance.document,
      HTMLElement: windowInstance.HTMLElement,
      Element: windowInstance.Element,
      Node: windowInstance.Node,
      Event: windowInstance.Event,
      ResizeObserver: windowInstance.ResizeObserver,
      localStorage: windowInstance.localStorage,
      sessionStorage: windowInstance.sessionStorage,
      IS_REACT_ACT_ENVIRONMENT: true,
    });
    host = document.createElement('div');
    document.body.append(host);
    const { createRoot } = await import('react-dom/client');
    root = createRoot(host);
  });

  afterEach(async () => {
    try {
      await act(async () => root.unmount());
    } finally {
      useUIStore.setState({ largeTextPasteBehavior: initialLargeTextPasteBehavior, selectionQuickReplies: initialSelectionQuickReplies });
      useChatSettingsTabStore.setState({ tab: 'messages' });
      windowInstance.close();
      for (const [name, descriptor] of globalDescriptors) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    }
  });

  test('the large-paste radios on the Composer tab select the fourth persisted choice', async () => {
    useChatSettingsTabStore.setState({ tab: 'composer' });
    await act(async () => root.render(
      <I18nProvider>
        <ChatSettings />
      </I18nProvider>,
    ));
    const group = host.querySelector('[data-settings-item="chat.large-text-paste"]');
    expect(group).not.toBeNull();
    const radios = group?.querySelectorAll<HTMLElement>('[role="radio"]');
    expect(radios?.length).toBe(4);
    const fourth = radios?.[3];
    if (!fourth) throw new Error('Missing fourth paste choice');
    expect(fourth.getAttribute('aria-label')).toBe('Large text paste: Paste inline, double-paste to attach');
    await act(async () => fourth.click());
    expect(useUIStore.getState().largeTextPasteBehavior).toBe('inline-double-paste');
    expect(fourth.getAttribute('aria-checked')).toBe('true');
  });

  test('the office document radios start on Ask each time and keep the chosen one', async () => {
    useChatSettingsTabStore.setState({ tab: 'composer' });
    useUIStore.getState().setDocumentAttachBehavior('ask');
    try {
      await act(async () => root.render(<I18nProvider><ChatSettings /></I18nProvider>));
      const group = host.querySelector('[data-settings-item="chat.document-attach"]');
      const radios = [...(group?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [])];
      expect(radios.map((radio) => radio.getAttribute('aria-label'))).toEqual([
        'Office documents: Ask each time',
        'Office documents: Attach as is',
        'Office documents: Convert to text',
      ]);
      expect(radios[0]?.getAttribute('aria-checked')).toBe('true');
      await act(async () => radios[1]?.click());
      expect(useUIStore.getState().documentAttachBehavior).toBe('save');
      const partialize = useUIStore.persist.getOptions().partialize;
      if (!partialize) throw new Error('Missing persisted slice');
      expect(z.object({ documentAttachBehavior: z.string() }).parse(partialize(useUIStore.getState())).documentAttachBehavior).toBe('save');
    } finally {
      useUIStore.getState().setDocumentAttachBehavior('ask');
    }
  });

  test('the Questions chips on the Composer tab switch questions into the chat and the choice persists', async () => {
    useChatSettingsTabStore.setState({ tab: 'composer' });
    useUIStore.setState({ questionsInChat: false });
    try {
      await act(async () => root.render(<I18nProvider><ChatSettings /></I18nProvider>));
      const row = host.querySelector('[data-settings-item="chat.questions-placement"]');
      if (!row) throw new Error('Missing questions row');
      const chip = (label: string) => [...row.querySelectorAll<HTMLElement>('button, [role="radio"]')].find((item) => item.textContent?.trim() === label);
      const inChat = chip('In the chat');
      if (!inChat) throw new Error('Missing "In the chat" chip');
      await act(async () => inChat.click());
      expect(useUIStore.getState().questionsInChat).toBe(true);
      const partialize = useUIStore.persist.getOptions().partialize;
      if (!partialize) throw new Error('Missing persisted slice');
      expect(z.object({ questionsInChat: z.boolean() }).parse(partialize(useUIStore.getState())).questionsInChat).toBe(true);
      const popup = chip('Pop-up');
      if (!popup) throw new Error('Missing "Pop-up" chip');
      await act(async () => popup.click());
      expect(useUIStore.getState().questionsInChat).toBe(false);
    } finally {
      useUIStore.setState({ questionsInChat: false });
    }
  });

  test('desktop keeps its cached rail while phones start off and offer only Timeline or Off', async () => {
    const { chatRailKind, promptNavigatorEnabled, mobileTimelineWidth } = useUIStore.getState();
    const { migrate, partialize } = useUIStore.persist.getOptions();
    const previous = { promptNavigatorEnabled: true, chatRailKind: 'prompt' };
    try {
      expect(await migrate?.({ ...previous }, 31)).toMatchObject(previous);
      window.__OPENCHAMBER_SURFACE__ = 'mobile';
      const off = { promptNavigatorEnabled: false, chatRailKind: 'timeline' } as const;
      expect(createInitialUIState()).toMatchObject({ ...off, mobileTimelineWidth: 14 });
      expect(await migrate?.({ ...previous }, 31)).toMatchObject(off);
      useUIStore.setState(off);
      await act(async () => root.render(<I18nProvider><ChatSettings /></I18nProvider>));
      const row = host.querySelector('[data-settings-item="chat.prompt-navigator"]');
      if (!row) throw new Error('Missing mobile rail');
      expect(row.textContent).not.toContain('Prompt navigator');
      expect(host.querySelector('[data-settings-item="chat.conversation-map"]')).toBeNull();
      const width = host.querySelector('[data-settings-item="chat.mobile-timeline-width"]');
      const input = width?.querySelector('input');
      const increase = width?.querySelector<HTMLButtonElement>('[aria-label="Increase value"]');
      const reset = width?.querySelector<HTMLButtonElement>('[aria-label="Reset timeline width"]');
      if (!input || !increase || !reset) throw new Error('Missing mobile timeline width controls');
      expect(input.value).toBe('14');
      expect(reset.disabled).toBe(true);
      await act(async () => increase.click());
      expect(input.value).toBe('15');
      expect(useUIStore.getState()).toMatchObject({ ...off, mobileTimelineWidth: 15 });
      await act(async () => reset.click());
      expect(input.value).toBe('14');
      for (const label of ['Timeline', 'Off']) {
        const choice = [...row.querySelectorAll<HTMLElement>('button, [role="radio"]')].find((item) => item.textContent?.trim() === label);
        if (!choice) throw new Error(`Missing ${label}`);
        await act(async () => choice.click());
        expect(partialize?.(useUIStore.getState())).toMatchObject({ ...off, promptNavigatorEnabled: label === 'Timeline' });
      }
    } finally {
      await act(async () => useUIStore.setState({ chatRailKind, promptNavigatorEnabled, mobileTimelineWidth }));
    }
  });

  test('Timeline width opens Messages from mobile search and stays hidden on desktop', async () => {
    const id = 'chat.mobile-timeline-width';
    const findWidth = (isMobile: boolean) => buildSettingsSearchResults({
      query: 'rail width',
      runtimeCtx: { ...runtimeCtx, isMobile },
      t: (key) => key,
      getPageTitle: (page) => page,
    }).find((item) => item.id === id);
    expect(findWidth(true)?.page).toBe('chat');
    expect(findWidth(false)).toBeUndefined();
    await act(async () => root.render(<I18nProvider><ChatSettings /></I18nProvider>));
    expect(host.querySelector(`[data-settings-item="${id}"]`)).toBeNull();
    expect(chatSettingsTabForSearchTarget(id)).toBe('messages');
  });

  test('editing search targets show warnings and privileged editing requires regular editing', async () => {
    const { allowChatFileEditing, allowPrivilegedChatFileEditing } = useUIStore.getState();
    try {
      useUIStore.setState({ allowChatFileEditing: false, allowPrivilegedChatFileEditing: false });
      await act(async () => root.render(<I18nProvider><ChatSettings /></I18nProvider>));
      const results = buildSettingsSearchResults({ query: 'edit files', runtimeCtx, t: (key) => key, getPageTitle: (page) => page });
      for (const id of ['chat.file-editing', 'chat.privileged-file-editing']) {
        expect(results.find((item) => item.id === id)?.page).toBe('chat');
        expect(chatSettingsTabForSearchTarget(id)).toBe('messages');
      }
      const regular = host.querySelector<HTMLElement>('[data-settings-item="chat.file-editing"]');
      const privileged = host.querySelector<HTMLElement>('[data-settings-item="chat.privileged-file-editing"]');
      if (!regular || !privileged) throw new Error('Missing editing settings');
      expect(regular.textContent).toContain('sensitive information');
      expect(privileged.textContent).toContain('passwordless sudo');
      expect(privileged.textContent).toContain('Each privileged save asks for confirmation');
      expect(privileged.getAttribute('aria-disabled')).toBe('true');
      await act(async () => privileged.click());
      expect(useUIStore.getState().allowPrivilegedChatFileEditing).toBe(false);
      await act(async () => regular.click());
      await act(async () => privileged.click());
      expect(useUIStore.getState().allowPrivilegedChatFileEditing).toBe(true);
      await act(async () => regular.click());
      expect(useUIStore.getState().allowPrivilegedChatFileEditing).toBe(false);
    } finally {
      await act(async () => useUIStore.setState({ allowChatFileEditing, allowPrivilegedChatFileEditing }));
    }
  });

  test('search finds the instruction history warning and toggle on Messages', async () => {
    const initial = useUIStore.getState().showInstructionHistory;
    try {
      const result = buildSettingsSearchResults({ query: 'AGENTS.md', runtimeCtx, t: (key) => key, getPageTitle: (page) => page })
        .find((item) => item.id === 'chat.instruction-history');
      expect(result?.page).toBe('chat');
      expect(chatSettingsTabForSearchTarget('chat.instruction-history')).toBe('messages');
      useChatSettingsTabStore.setState({ tab: 'messages' });
      useUIStore.setState({ showInstructionHistory: false });
      await act(async () => root.render(<I18nProvider><ChatSettings /></I18nProvider>));
      const row = host.querySelector<HTMLElement>('[data-settings-item="chat.instruction-history"]');
      if (!row) throw new Error('Missing instruction history row');
      expect(row.textContent).toContain('sensitive information');
      expect(row.getAttribute('aria-pressed')).toBe('false');
      await act(async () => row.click());
      expect(row.getAttribute('aria-pressed')).toBe('true');
      const partialize = useUIStore.persist.getOptions().partialize;
      expect(partialize?.(useUIStore.getState())).toMatchObject({ showInstructionHistory: true });
    } finally {
      await act(async () => useUIStore.setState({ showInstructionHistory: initial }));
    }
  });

  test('search reaches the quick reply list and it grows from one default to at most five', async () => {
    const t = (key: I18nKey): string => key;
    const result = buildSettingsSearchResults({ query: 'quick replies', runtimeCtx, t, getPageTitle: (page) => `${page}-page` })
      .find((item) => item.id === 'chat.selection-quick-replies');
    expect(result?.page).toBe('chat');
    expect(chatSettingsTabForSearchTarget('chat.selection-quick-replies')).toBe('composer');
    useChatSettingsTabStore.setState({ tab: 'composer' });
    useUIStore.setState({ selectionQuickReplies: useUIStore.getInitialState().selectionQuickReplies });
    await act(async () => root.render(<I18nProvider><ChatSettings /></I18nProvider>));

    const field = host.querySelector<HTMLInputElement>('[data-settings-item="chat.selection-quick-replies"] input[placeholder="Reply to insert"]');
    if (!field) throw new Error('Missing selection quick reply field');
    expect(field.value).toBe('Sounds good');
    expect(field.placeholder).toBe('Reply to insert');
    const setValue = Object.getOwnPropertyDescriptor(windowInstance.HTMLInputElement.prototype, 'value')?.set;
    if (!setValue) throw new Error('Missing input value setter');
    await act(async () => {
      setValue.call(field, 'Ship this');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(useUIStore.getState().selectionQuickReplies).toEqual([{ icon: 'thumb-up', prompt: 'Ship this' }]);

    const add = [...host.querySelectorAll<HTMLButtonElement>('[data-settings-item="chat.selection-quick-replies"] button')]
      .find((button) => button.textContent?.includes('Add quick reply'));
    if (!add) throw new Error('Missing add quick reply action');
    await act(async () => add.click());
    expect(useUIStore.getState().selectionQuickReplies).toHaveLength(2);
    await act(async () => add.click());
    expect(useUIStore.getState().selectionQuickReplies).toHaveLength(2);

    const fieldSelector = '[data-settings-item="chat.selection-quick-replies"] input[placeholder="Reply to insert"]';
    for (let count = 2; count < 5; count += 1) {
      const fields = host.querySelectorAll<HTMLInputElement>(fieldSelector);
      const lastField = fields[count - 1];
      if (!lastField) throw new Error('Missing added quick reply field');
      await act(async () => {
        setValue.call(lastField, `Reply ${count}`);
        lastField.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await act(async () => add.click());
      expect(host.querySelectorAll(fieldSelector)).toHaveLength(count + 1);
    }
    expect(add.disabled).toBe(true);

    const remove = host.querySelector<HTMLButtonElement>('[data-settings-item="chat.selection-quick-replies"] button[aria-label="Remove quick reply 1"]');
    if (!remove) throw new Error('Missing remove quick reply action');
    await act(async () => remove.click());
    expect(useUIStore.getState().selectionQuickReplies.map((reply) => reply.prompt)).toEqual(['Reply 2', 'Reply 3', 'Reply 4', '']);
    expect(add.disabled).toBe(false);
  });
});
