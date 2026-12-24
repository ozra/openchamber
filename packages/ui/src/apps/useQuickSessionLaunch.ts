import { flushSync } from 'react-dom';

import { CHAT_INPUT_EDITOR_SELECTOR } from '@/components/chat/composer/editor/dom';
import { toast } from '@/components/ui';
import { keepWorkDraftOwnSlot } from '@/lib/chatDraftPersistence';
import { isChatDirectoryPath } from '@/lib/chatDirectories';
import { useI18n } from '@/lib/i18n';
import { normalizePath } from '@/lib/pathNormalization';
import { isSpaceArchiveDirectory } from '@/lib/spaces/space-archives';
import { isSpaceDirectoryClosedToNewSessions } from '@/lib/spaces/spaces-store';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { createSessionDraftId } from '@/stores/useSessionDraftsStore';
import { useUIStore } from '@/stores/useUIStore';
import { useInputStore } from '@/sync/input-store';
import { useSessionUIStore } from '@/sync/session-ui-store';

export function useQuickSessionLaunch(): (projectId: string, mode: 'type' | 'dictate') => void {
  const { t } = useI18n();

  return (projectId, mode) => {
    const projects = useProjectsStore.getState();
    const project = projects.projects.find((entry) => entry.id === projectId);
    const directory = normalizePath(project?.path);
    if (!projects.hasServerSnapshot || !projectId || !directory || isChatDirectoryPath(directory)
      || isSpaceArchiveDirectory(directory) || isSpaceDirectoryClosedToNewSessions(directory)) {
      toast.error(t('mobile.quickSession.projectUnavailable'));
      return;
    }

    if (document.querySelector('[data-dictation-actions]')) {
      toast.error(t('mobile.quickSession.finishDictation'));
      return;
    }
    const workDraftId = createSessionDraftId();
    keepWorkDraftOwnSlot(workDraftId);
    flushSync(() => {
      useUIStore.getState().setRunOverviewKey(null);
      projects.setActiveProjectIdOnly(projectId);
      useSessionUIStore.getState().openNewSessionDraft({
        workDraftId, selectedProjectId: projectId, directoryOverride: directory, preserveDirectoryOverride: true,
      });
      const draft = useSessionUIStore.getState().newSessionDraft;
      if (mode === 'dictate' && draft.open && draft.workDraftId === workDraftId
        && draft.selectedProjectId === projectId && draft.directoryOverride === directory) {
        useInputStore.getState().requestDraftDictation(draft.draftId);
      }
    });

    const draft = useSessionUIStore.getState().newSessionDraft;
    if (!draft.open || draft.workDraftId !== workDraftId || draft.selectedProjectId !== projectId
      || draft.directoryOverride !== directory) return;
    const form = document.querySelector<HTMLFormElement>(`form[data-mobile-draft-id="${draft.draftId}"]`);
    if (mode === 'dictate') {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      if (!form?.querySelector('[data-composer-dictation]')) {
        toast.error(t('mobile.quickSession.dictationUnavailable'));
      }
      return;
    }
    const pill = form?.querySelector<HTMLButtonElement>('button[data-composer-morph-prompt]');
    if (pill) pill.click();
    else form?.querySelector<HTMLElement>(CHAT_INPUT_EDITOR_SELECTOR)?.focus();
  };
}
