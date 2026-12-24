import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from '@/lib/i18n';
import { OutdatedServerNotice } from './OutdatedServerNotice';

test('a failed check on an old server keeps generic recovery instructions until the server confirms a fork build', async () => {
  const dom = new Window({ url: 'http://localhost' });
  let response = Response.json({ error: 'Update check unavailable' }, { status: 503 });
  const globals = {
    window: dom, document: dom.document, HTMLElement: dom.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true, fetch: async () => response,
  };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, globals);
  const host = document.createElement('div');
  const root = createRoot(host);
  const check = () => act(async () => { host.querySelector('button')?.click(); });
  try {
    await act(async () => root.render(<I18nProvider><OutdatedServerNotice version="1.9.0" /></I18nProvider>));
    await check();
    expect(host.textContent).toContain('Update check unavailable');
    expect(host.textContent).not.toContain('ozra/openchamber');
    expect(host.querySelector('code')?.textContent).toBe('openchamber update');

    response = Response.json({ available: false, forkUpdate: {
      status: 'unknown', current: 'unknown', latest: null, url: 'https://github.com/ozra/openchamber/commits/main',
    } });
    await check();
    expect(host.textContent).toContain('Could not compare this build');
    expect(host.querySelector('code')).toBeNull();

    response = Response.json({ available: false, forkUpdate: {
      status: 'current', current: 'abc', latest: 'abc', url: 'https://github.com/ozra/openchamber/commits/main',
      installedVersion: '2.10.2-orc1-dev', latestVersion: '2.10.2-orc1',
    } });
    await check();
    expect(host.textContent).toContain('Installed: 2.10.2-orc1-dev');
    expect(host.textContent).toContain('Latest: 2.10.2-orc1');
  } finally {
    await act(async () => root.unmount());
    await dom.happyDOM.close();
    for (const key of Object.keys(globals)) {
      const descriptor = previous[key];
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
