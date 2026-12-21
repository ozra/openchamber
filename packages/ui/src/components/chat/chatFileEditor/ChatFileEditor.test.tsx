import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { I18nProvider } from '@/lib/i18n';

test('every elevated or outside save requires fresh approval and failures retain drafts', async () => {
  const browser = new Window({ url: 'http://localhost' });
  const requests: unknown[] = [];
  const file = { path: '/resolved/file', version: 'v1', text: 'live', outside: true, privileged: true };
  const windows = { ...file, path: 'C:\\repo\\notes.txt', text: 'one\r\ntwo', privileged: false };
  const replies = [
    Response.json({ error: 'denied' }, { status: 403 }),
    Response.json(file),
    Response.json({ error: 'conflict' }, { status: 409 }),
    Response.json({ ...file, text: 'edited', version: 'v2' }),
    Response.json({ ...file, outside: false, privileged: false }),
    Response.json({ error: 'denied' }, { status: 403 }),
    Response.json(windows),
    Response.json({ ...windows, text: 'three\r\nfour', version: 'v2' }),
    new Response(null, { status: 401 }),
    Response.json({ error: 'denied' }, { status: 403 }),
    Response.json({ ...file, outside: false }),
    Response.json({ error: 'privileged-unavailable' }, { status: 400 }),
  ];
  const globals = {
    window: browser, document: browser.document, navigator: browser.navigator,
    localStorage: browser.localStorage, sessionStorage: browser.sessionStorage,
    HTMLElement: browser.HTMLElement, Element: browser.Element, Node: browser.Node,
    Event: browser.Event, CustomEvent: browser.CustomEvent, MouseEvent: browser.MouseEvent,
    HTMLInputElement: browser.HTMLInputElement, HTMLButtonElement: browser.HTMLButtonElement,
    MutationObserver: browser.MutationObserver, ResizeObserver: browser.ResizeObserver,
    getComputedStyle: browser.getComputedStyle.bind(browser),
    requestAnimationFrame: browser.requestAnimationFrame.bind(browser),
    cancelAnimationFrame: browser.cancelAnimationFrame.bind(browser), IS_REACT_ACT_ENVIRONMENT: true,
    fetch: Object.assign(async (url: RequestInfo | URL, init?: RequestInit) => {
      if (!String(url).includes('/chat-file-editor/')) return Response.json({});
      requests.push([String(url), init?.method, JSON.parse(String(init?.body))]);
      return replies.shift();
    }, globalThis.fetch),
  };
  const descriptors = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  const host = document.createElement('div');
  document.body.append(host);
  const { createRoot } = await import('react-dom/client');
  const { EditorView } = await import('@codemirror/view');
  const { ThemeSystemProvider } = await import('@/contexts/ThemeSystemContext');
  const { ChatFileEditor } = await import('./ChatFileEditor');
  const { useUIStore } = await import('@/stores/useUIStore');
  const original = useUIStore.getState();
  const root = createRoot(host);
  const render = (path: string) => act(async () => root.render(
    <ThemeSystemProvider>
      <I18nProvider><ChatFileEditor sessionID="s/1" path={path} onClose={() => {}} /></I18nProvider>
    </ThemeSystemProvider>,
  ));
  const click = (label: string) => act(async () => {
    const button = Array.from(document.querySelectorAll('button')).find((node) => node.textContent === label);
    if (!button) throw new Error(`Missing ${label}: ${document.body.textContent}`);
    button.click();
  });
  const edit = (insert: string) => act(async () => {
    const view = EditorView.findFromDOM(document.querySelector('.cm-content')!);
    if (!view) throw new Error('Missing editor');
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert } });
  });
  try {
    browser.localStorage.setItem('themeMode', 'dark');
    useUIStore.setState({ allowChatFileEditing: true, allowPrivilegedChatFileEditing: true });
    await render('link');
    expect(requests).toEqual([['/api/chat-file-editor/s%2F1/open', 'POST', { path: 'link', privileged: false }]]);
    await click('Open with elevated privileges');
    expect(document.body.textContent).toContain('Outside working directory');
    expect(document.body.textContent).toContain('Privileged');
    const editor = EditorView.findFromDOM(document.querySelector('.cm-content')!);
    expect(editor?.state.facet(EditorView.darkTheme)).toBe(true);
    await edit('edited');
    await click('Save file');
    expect(document.querySelectorAll('[role="dialog"]')[1]?.textContent).toContain(file.path);
    await click('Cancel');
    expect(requests).toHaveLength(2);
    await click('Save file');
    await click('Save changes');
    expect(requests[2]).toEqual(['/api/chat-file-editor/s%2F1/save', 'POST', {
      path: 'link', version: 'v1', text: 'edited', privileged: true, confirmedOutside: true, confirmedPrivileged: true,
    }]);
    expect(document.querySelector('.cm-content')?.textContent).toBe('edited');
    await click('Save file');
    expect(requests).toHaveLength(3);
    await click('Save changes');
    await edit('again');
    await click('Save file');
    expect(requests).toHaveLength(4);
    await click('Cancel');
    await render('inside');
    await edit('ordinary');
    await click('Save file');
    expect(requests[5]).toEqual(['/api/chat-file-editor/s%2F1/save', 'POST', {
      path: 'inside', version: 'v1', text: 'ordinary', privileged: false, confirmedOutside: false,
    }]);
    expect(document.body.textContent).not.toContain('Open with elevated privileges');
    expect(document.querySelector('.cm-content')?.textContent).toBe('ordinary');
    await render(windows.path);
    expect(requests[6]).toEqual(['/api/chat-file-editor/s%2F1/open', 'POST', { path: windows.path, privileged: false }]);
    await edit('three\nfour');
    await click('Save file');
    expect(requests).toHaveLength(7);
    await click('Save changes');
    expect(requests[7]).toEqual(['/api/chat-file-editor/s%2F1/save', 'POST', {
      path: windows.path, version: 'v1', text: 'three\r\nfour', privileged: false, confirmedOutside: true,
    }]);
    await edit('another edit');
    await act(async () => { useUIStore.setState({ allowChatFileEditing: false }); });
    await click('Save file');
    expect(requests).toHaveLength(8);
    expect(document.querySelector('.cm-content')?.textContent).toBe('another edit');
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('File editing is off');
    await act(async () => { useUIStore.setState({ allowChatFileEditing: true }); });
    await render('sign-in');
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Sign in');
    expect(document.body.textContent).not.toContain('Open with elevated privileges');
    await render('restricted');
    await click('Open with elevated privileges');
    await edit('keep this');
    await click('Save file');
    expect(document.querySelectorAll('[role="dialog"]')[1]?.textContent).toContain('Save with elevated privileges?');
    await click('Cancel');
    expect(requests).toHaveLength(11);
    await click('Save file');
    await click('Save changes');
    expect(requests[11]).toEqual(['/api/chat-file-editor/s%2F1/save', 'POST', {
      path: 'restricted', version: 'v1', text: 'keep this', privileged: true, confirmedOutside: false, confirmedPrivileged: true,
    }]);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Linux server');
    expect(document.querySelector('.cm-content')?.textContent).toBe('keep this');
  } finally {
    await act(async () => root.unmount());
    useUIStore.setState(original, true);
    await browser.happyDOM.close();
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
