import { z } from 'zod';

export const releaseDirectory = '/opt/sysop/openchamber-android';
export const privateAndroidVersion = /^\d+\.\d+\.\d+-(?:oscar|orc[1-9]\d*(?:-dev)?)$/;

const androidRelease = z.object({
  versionCode: z.number().int().positive().max(2100000000),
  version: z.string().regex(privateAndroidVersion),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export function newerAndroidRelease(build: string, data: unknown) {
  const installed = Number(build);
  if (!Number.isSafeInteger(installed) || installed < 1) throw new Error('Invalid Android build');
  const release = androidRelease.parse(data);
  return release.versionCode > installed ? release : null;
}
