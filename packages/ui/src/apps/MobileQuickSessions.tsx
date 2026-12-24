import React from 'react';

import { Icon } from '@/components/icon/Icon';
import { MOBILE_HEADER_BUTTON_CLASS } from '@/components/ui/mobileHeader';
import { useI18n } from '@/lib/i18n';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useUIStore } from '@/stores/useUIStore';
import { useQuickSessionLaunch } from './useQuickSessionLaunch';

export function MobileQuickSessions({ onLaunch }: { onLaunch: () => void }) {
  const { t } = useI18n();
  const projectId = useUIStore((state) => state.mobileQuickProjectId);
  const showNew = useUIStore((state) => state.mobileQuickNewVisible);
  const showDictation = useUIStore((state) => state.mobileQuickDictationVisible);
  const project = useProjectsStore((state) => state.projects.find((item) => item.id === projectId));
  const launch = useQuickSessionLaunch();
  if (!project) return null;

  const label = project.label?.trim() || project.path.split(/[/\\]/).filter(Boolean).at(-1) || project.path;
  const open = (mode: 'type' | 'dictate') => {
    onLaunch();
    launch(projectId, mode);
  };
  return (
    <>
      {showNew ? (
        <button type="button" className={MOBILE_HEADER_BUTTON_CLASS}
          aria-label={t('mobile.quickSession.type', { project: label })} onClick={() => open('type')}>
          <Icon name="add" className="size-5" />
        </button>
      ) : null}
      {showDictation ? (
        <button type="button" className={MOBILE_HEADER_BUTTON_CLASS}
          aria-label={t('mobile.quickSession.dictate', { project: label })} onClick={() => open('dictate')}>
          <Icon name="mic" className="size-5" />
          <Icon name="add" className="absolute end-1 top-1 size-3" />
        </button>
      ) : null}
    </>
  );
}
