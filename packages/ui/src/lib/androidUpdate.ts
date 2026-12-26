import { newerAndroidRelease, privateAndroidVersion, releaseDirectory } from './androidRelease';
import { runtimeFetch } from './runtime-fetch';
import { captureRuntimeInstance } from './runtime-switch';
import { getRuntimeUrlResolver } from './runtime-url';
import type { UpdateInfo } from './updateTypes';

export async function checkAndroidRelease(): Promise<UpdateInfo | null> {
  const { App } = await import('@capacitor/app');
  return checkInstalledAndroidRelease(await App.getInfo());
}

export async function checkInstalledAndroidRelease({ version, build }: { version: string; build: string }): Promise<UpdateInfo | null> {
  if (!privateAndroidVersion.test(version)) return null;
  const isCurrentVisit = captureRuntimeInstance();
  const resolver = getRuntimeUrlResolver();
  const manifest = resolver.rawFile(`${releaseDirectory}/latest-fork.json`, { allowOutsideWorkspace: true });
  if (!manifest.startsWith('https://')) throw new Error('Android updates require a direct HTTPS connection');
  const response = await runtimeFetch(manifest, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000), isCurrentVisit,
  });
  if (!response.ok || resolver !== getRuntimeUrlResolver()) throw new Error('Android update check failed');
  const release = newerAndroidRelease(build, await response.json());
  if (!isCurrentVisit()) throw new Error('Android update server changed');
  if (!release) return { available: false, currentVersion: version };
  return {
    available: true,
    currentVersion: version,
    version: release.version,
    androidRelease: release,
    downloadUrl: resolver.rawFile(`${releaseDirectory}/OpenChamber-${release.versionCode}.apk`, {
      allowOutsideWorkspace: true, download: true,
    }),
  };
}
