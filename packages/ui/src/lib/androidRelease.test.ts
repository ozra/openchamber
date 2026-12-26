import { expect, test } from 'bun:test';
import { newerAndroidRelease } from './androidRelease';
import { checkInstalledAndroidRelease } from './androidUpdate';
import { configureRuntimeUrlResolver, getRuntimeUrlResolver, setRuntimeUrlResolver } from './runtime-url';
import { setRuntimeBearerToken } from './runtime-auth';

const release = { versionCode: 3, version: '1.0.2-oscar', sha256: 'a'.repeat(64) };
test('only offer a higher Android build, not a server version', () => {
  expect(newerAndroidRelease('2', release)).toEqual(release);
  expect(newerAndroidRelease('3', release)).toBeNull();
  expect(newerAndroidRelease('4', release)).toBeNull();
});
test('a manifest cannot choose a URL, path, or malformed release identity', () => {
  for (const invalid of [{ url: 'https://example.com' }, { version: '../app' }, { version: '2.10.2-orc0' }, { versionCode: 3.1 }, { sha256: '' }]) {
    expect(() => newerAndroidRelease('2', { ...release, ...invalid })).toThrow();
  }
  expect(() => newerAndroidRelease('', release)).toThrow();
});

test('private Android updates use the active login but never put credentials in the link', async () => {
  const resolver = getRuntimeUrlResolver();
  const original = globalThis.fetch;
  try {
    configureRuntimeUrlResolver({ apiBaseUrl: 'https://test.example' });
    setRuntimeBearerToken('test-token');
    let checks = 0;
    globalThis.fetch = Object.assign(async (input: RequestInfo | URL, init?: RequestInit) => {
      checks++;
      const request = new URL(String(input));
      expect(request.origin).toBe('https://test.example');
      expect(request.searchParams.get('path')?.endsWith('/latest-fork.json')).toBe(true);
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-token');
      return Response.json({ ...release, versionCode: 4, version: '2.10.2-orc1-dev' });
    }, original);
    expect(await checkInstalledAndroidRelease({ version: '1.0', build: '1' })).toBeNull();
    const info = await checkInstalledAndroidRelease({ version: '1.0.2-oscar', build: '3' });
    expect((await checkInstalledAndroidRelease({ version: '2.10.2-orc1', build: '4' }))?.available).toBe(false);
    expect(checks).toBe(2);
    expect(info?.available).toBe(true);
    const url = new URL(info!.downloadUrl!);
    expect(url.searchParams.get('path')?.endsWith('/OpenChamber-4.apk')).toBe(true);
    expect(url.href).not.toContain('test-token');
  } finally {
    globalThis.fetch = original;
    setRuntimeBearerToken(null);
    setRuntimeUrlResolver(resolver);
  }
});
