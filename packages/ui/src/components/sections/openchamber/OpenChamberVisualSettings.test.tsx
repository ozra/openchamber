import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { ThemeSystemProvider } from '@/contexts/ThemeSystemContext';
import { ThemeProvider } from '@/components/providers/ThemeProvider';
import { useUIStore } from '@/stores/useUIStore';
import { getSafeStorage } from '@/stores/utils/safeStorage';
import { RuntimeAPIContext } from '@/contexts/runtimeAPIContext';
import type { RuntimeAPIs } from '@/lib/api/types';
import { I18nProvider } from '@/lib/i18n';
import { useSessionDisplayStore } from '@/stores/useSessionDisplayStore';

import { OpenChamberVisualSettings } from './OpenChamberVisualSettings';

// SAFETY: This render path only reads the optional terminal methods, so no other runtime API can be called.
const runtimeAPIs = { terminal: {} } as RuntimeAPIs;

describe('OpenChamberVisualSettings', () => {
  let windowInstance: Window;
  let host: HTMLDivElement;
  let root: Root;
  let initialAnimatedActivityIndicators: boolean;
  let globalDescriptors: Map<string, PropertyDescriptor | undefined>;

  const globalNames = ['window', 'document', 'HTMLElement', 'Element', 'Node', 'localStorage', 'sessionStorage', 'IS_REACT_ACT_ENVIRONMENT'];

  beforeEach(() => {
    windowInstance = new Window();
    initialAnimatedActivityIndicators = useSessionDisplayStore.getState().animatedActivityIndicators;
    globalDescriptors = new Map(globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
    Object.assign(globalThis, {
      window: windowInstance,
      document: windowInstance.document,
      HTMLElement: windowInstance.HTMLElement,
      Element: windowInstance.Element,
      Node: windowInstance.Node,
      localStorage: windowInstance.localStorage,
      sessionStorage: windowInstance.sessionStorage,
      IS_REACT_ACT_ENVIRONMENT: true,
    });
    host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    try {
      await act(async () => root.unmount());
    } finally {
      useSessionDisplayStore.setState({ animatedActivityIndicators: initialAnimatedActivityIndicators });
      windowInstance.close();
      for (const [name, descriptor] of globalDescriptors) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else Reflect.deleteProperty(globalThis, name);
      }
    }
  });

  test('mobile zoom follows the device, changes live, and resets independently of density', async () => {
    window.__OPENCHAMBER_SURFACE__ = 'mobile';
    const storage = getSafeStorage();
    const { mobileZoom, padding, relativeLineDensity } = useUIStore.getState();
    const scale = () => document.documentElement.style.getPropertyValue('--oc-mobile-zoom');
    try {
      storage.setItem('openchamber.mobileZoom', '120');
      await act(async () => root.render(
        <RuntimeAPIContext.Provider value={runtimeAPIs}>
          <ThemeSystemProvider>
            <ThemeProvider>
              <I18nProvider>
                <OpenChamberVisualSettings visibleSettings={['spacing']} />
              </I18nProvider>
            </ThemeProvider>
          </ThemeSystemProvider>
        </RuntimeAPIContext.Provider>,
      ));
      expect(scale()).toBe('1.2');
      const row = host.querySelector('[data-settings-item="appearance.mobile-zoom"] [role="group"]');
      const buttons = row?.querySelectorAll('button');
      if (!buttons || buttons.length !== 3) throw new Error('Missing mobile zoom controls');
      await act(async () => buttons[1].click());
      expect(scale()).toBe('1.25');
      expect(storage.getItem('openchamber.mobileZoom')).toBe('125');
      for (let i = 0; i < 11; i++) await act(async () => buttons[1].click());
      expect(scale()).toBe('1.75');
      expect(buttons[1].disabled).toBe(true);
      for (let i = 0; i < 21; i++) await act(async () => buttons[0].click());
      expect(scale()).toBe('0.75');
      expect(buttons[0].disabled).toBe(true);
      await act(async () => buttons[2].click());
      expect(scale()).toBe('');
      expect(storage.getItem('openchamber.mobileZoom')).toBe('100');
      expect(useUIStore.getState()).toMatchObject({ padding, relativeLineDensity });
    } finally {
      storage.removeItem('openchamber.mobileZoom');
      await act(async () => useUIStore.setState({ mobileZoom, padding, relativeLineDensity }));
    }
  });

  test('renders session activity when it is the only visible setting', async () => {
    await act(async () => root.render(
      <RuntimeAPIContext.Provider value={runtimeAPIs}>
        <ThemeSystemProvider>
          <I18nProvider>
            <OpenChamberVisualSettings visibleSettings={['animatedActivityIndicators']} />
          </I18nProvider>
        </ThemeSystemProvider>
      </RuntimeAPIContext.Provider>,
    ));

    expect(host.querySelector('[data-settings-item="appearance.session-activity"]')).not.toBeNull();
  });
});
