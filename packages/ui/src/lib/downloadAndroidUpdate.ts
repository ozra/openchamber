import { registerPlugin } from '@capacitor/core';
import { toast } from '@/components/ui/toast';
import { useUpdateStore } from '@/stores/useUpdateStore';
import { buildRuntimeAuthHeaders } from './runtime-auth';
import { captureRuntimeInstance } from './runtime-switch';
import { getRuntimeUrlResolver } from './runtime-url';
import { releaseDirectory } from './androidRelease';
import { openExternalUrl } from './url';
import { formatMessage, useI18nStore } from './i18n/store';

type Installer = {
  install(options: { url: string; authorization: string; versionCode: number; version: string; sha256: string }): Promise<void>;
};

let installer: Installer | undefined;
let pending = false;

export async function downloadAndroidUpdate(url: string) {
  if (pending) return;
  const info = useUpdateStore.getState().info;
  if (!info || info.downloadUrl !== url) return;
  const release = info.androidRelease;
  if (!release) return openExternalUrl(url);

  pending = true;
  const dictionary = useI18nStore.getState().dictionary;
  const id = toast.loading(formatMessage(dictionary, 'mobileUpdate.toast.downloading'));
  try {
    const current = captureRuntimeInstance();
    const expected = getRuntimeUrlResolver().rawFile(`${releaseDirectory}/OpenChamber-${release.versionCode}.apk`, {
      allowOutsideWorkspace: true, download: true,
    });
    if (expected !== url || !url.startsWith('https://')) throw new Error('Server changed');
    const authorization = (await buildRuntimeAuthHeaders()).get('Authorization');
    if (!current() || !authorization?.startsWith('Bearer ')) throw new Error('Login required');
    installer ??= registerPlugin<Installer>('AndroidUpdate');
    await installer.install({ url, authorization, ...release });
  } catch {
    toast.error(formatMessage(dictionary, 'mobileUpdate.toast.installFailed'));
  } finally {
    pending = false;
    toast.dismiss(id);
  }
}
