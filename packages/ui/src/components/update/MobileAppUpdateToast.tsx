import * as React from 'react';

import { Icon } from '@/components/icon/Icon';
import { toast } from '@/components/ui/toast';
import { useI18n } from '@/lib/i18n';
import { getClientPlatform } from '@/lib/platform';
import { downloadAndroidUpdate } from '@/lib/downloadAndroidUpdate';
import { useUpdateStore } from '@/stores/useUpdateStore';
import { getDeferredSafeStorage } from '@/stores/utils/safeStorage';

const TOAST_ID = 'mobile-app-update-available';
const DISMISSED_VERSION_KEY = 'mobile-app-update-toast-dismissed-version';

export const MobileAppUpdateToast: React.FC = () => {
  const { t } = useI18n();
  const available = useUpdateStore((state) => state.available);
  const runtimeType = useUpdateStore((state) => state.runtimeType);
  const version = useUpdateStore((state) => state.info?.version);
  const build = useUpdateStore((state) => state.info?.androidRelease?.versionCode);
  const downloadUrl = useUpdateStore((state) => state.info?.downloadUrl);
  const seenVersionsRef = React.useRef(new Set<string>());

  React.useEffect(() => {
    if (getClientPlatform() !== 'android' || runtimeType !== 'mobile' || !available || !version || !downloadUrl) {
      toast.dismiss(TOAST_ID);
      return;
    }

    const offer = build ? `${version}#${build}` : version;
    if (getDeferredSafeStorage().getItem(DISMISSED_VERSION_KEY) === offer) {
      return;
    }

    if (seenVersionsRef.current.has(offer)) {
      return;
    }

    seenVersionsRef.current.add(offer);

    toast.info(t('mobileUpdate.toast.available.title'), {
      id: TOAST_ID,
      description: t('mobileUpdate.toast.available.description', { version: build ? `${version} (#${build})` : version }),
      duration: Infinity,
      icon: <Icon name="download" className="h-4 w-4 text-muted-foreground" />,
      action: {
        label: t('mobileUpdate.toast.actions.download'),
        onClick: () => {
          void downloadAndroidUpdate(downloadUrl);
        },
      },
      // external: https://github.com/emilkowalski/sonner/blob/main/src/index.tsx Sonner calls onDismiss for programmatic dismissal as well as closing or swiping.
      onDismiss: () => {
        const current = useUpdateStore.getState();
        if (current.available && current.info?.version === version && current.info.androidRelease?.versionCode === build) {
          getDeferredSafeStorage().setItem(DISMISSED_VERSION_KEY, offer);
        }
      },
    });
  }, [available, build, downloadUrl, runtimeType, t, version]);

  return null;
};
