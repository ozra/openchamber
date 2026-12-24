import React from 'react';
import type { UpdateInfo } from '@/lib/desktop';
import { useI18n } from '@/lib/i18n';

export function ForkVersions({ fork }: { fork: NonNullable<UpdateInfo['forkUpdate']> }) {
  const { t } = useI18n();
  return (
    <>
      {fork.installedVersion && <>{t('updateDialog.fork.installed', { version: fork.installedVersion })}<br /></>}
      {fork.latestVersion && <>{t('updateDialog.fork.latest', { version: fork.latestVersion })}<br /></>}
    </>
  );
}
