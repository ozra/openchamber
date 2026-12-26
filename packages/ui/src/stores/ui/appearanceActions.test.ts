import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { getSafeStorage } from '../utils/safeStorage';
import { followDeviceDensity } from './appearanceActions';

test('density follows another tab and survives a stale UI snapshot', async () => {
  const dom = new Window({ url: 'http://localhost' });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: dom });
  const storage = getSafeStorage();
  const changes: unknown[] = [];
  const record = (spacing?: number, lines?: number, width?: number) => changes.push([spacing, lines, width]);
  const stop = followDeviceDensity(record);
  try {
    storage.setItem('openchamber.spacingDensity', '37');
    storage.setItem('openchamber.relativeLineDensity', '85');
    dom.dispatchEvent(new dom.StorageEvent('storage', { key: 'openchamber.spacingDensity' }));
    storage.setItem('openchamber.mobileTimelineWidth', '23');
    dom.dispatchEvent(new dom.StorageEvent('storage', { key: 'openchamber.mobileTimelineWidth' }));
    storage.setItem('ui-store', JSON.stringify({ state: { padding: 100 } }));
    dom.dispatchEvent(new dom.StorageEvent('storage', { key: 'ui-store' }));
    expect(changes).toEqual([[undefined, undefined, undefined], [37, 85, undefined], [37, 85, 23]]);
    stop();
    followDeviceDensity(record)();
    expect(changes.at(-1)).toEqual([37, 85, 23]);
  } finally {
    stop();
    storage.removeItem('openchamber.spacingDensity');
    storage.removeItem('openchamber.relativeLineDensity');
    storage.removeItem('openchamber.mobileTimelineWidth');
    storage.removeItem('ui-store');
    if (original) Object.defineProperty(globalThis, 'window', original);
    else Reflect.deleteProperty(globalThis, 'window');
    await dom.happyDOM.close();
  }
});
