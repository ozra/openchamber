// Run with Node and an isolated mobile.html Chrome target's debugger URL.
// Open the session drawer first, with two distinct top-level rows visible.
import assert from 'node:assert/strict';
import { CdpClient, evaluateValue, wait } from '../../../scripts/perf/cdp.mjs';

const client = new CdpClient(process.argv[2]);
await client.connect();
const touch = async (point, duration) => {
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await wait(duration);
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
const rows = () => evaluateValue(client, `Array.from(document.querySelectorAll('[data-mobile-session-row]'), el => {
  const rect = el.getBoundingClientRect();
  return {x: rect.x + 100, y: rect.y + rect.height / 2};
}).filter(p => p.x > 0 && p.y > 60 && p.y < innerHeight / 2)`);
const items = () => evaluateValue(client, `Array.from(document.querySelectorAll('[role=menu][data-open] [role=menuitem]'), e => e.ariaLabel)`);
try {
  await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await wait(350);
  const [first, second] = await rows();
  assert.ok(first && second);
  const target = { x: 200, y: second.y };
  const outside = { x: 40, y: first.y };
  await touch(target, 60);
  await wait(100);
  assert.match((await items())[4], /^Open /);
  const center = await evaluateValue(client, `(() => {
    const b = document.querySelectorAll('[role=menuitem]')[4].getBoundingClientRect();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  })()`);
  assert.deepEqual(center, target);
  const deleteTile = 'document.querySelectorAll("[role=menuitem]")[0]';
  await evaluateValue(client, `${deleteTile}.focus()`);
  const enter = { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
  await client.send('Input.dispatchKeyEvent', enter);
  await wait(60);
  assert.match((await items())[0], /^Confirm deleting /);
  await client.send('Input.dispatchKeyEvent', { ...enter, autoRepeat: true });
  await client.send('Input.dispatchKeyEvent', { ...enter, type: 'keyUp' });
  await wait(60);
  assert.match((await items())[0], /^Confirm deleting /);
  await touch(outside, 60);
  await wait(350);
  assert.deepEqual(await items(), []);
  assert.ok((await rows()).length >= 2, 'The outside tap must leave the drawer open');
  await touch(outside, 60);
  await wait(80);
  assert.equal((await items()).length, 9);
  // The left column now sits under the finger. A quick second tap still opens the row.
  await touch(outside, 60);
  await wait(400);
  assert.deepEqual(await rows(), []);
} finally {
  client.close();
}
