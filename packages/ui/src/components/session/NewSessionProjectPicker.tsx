import React from 'react';
import { focusChatInput } from '@/components/chat/composer/editor/dom';
import { Command as CommandPrimitive } from 'cmdk';
import { ProjectLabel } from '@/components/chat/composer/ui/DraftProjectLabel';
import { getProjectDisplayLabel, type DraftTargetProject } from '@/components/chat/composer/state/useDraftTarget';
import { Command, CommandInput, CommandItem, CommandEmpty } from '@/components/ui/command';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useThemeSystem } from '@/contexts/useThemeSystem';
import { CHAT_DRAFT_PROJECT_ID } from '@/lib/chatDirectories';
import { useI18n } from '@/lib/i18n';
import { isIMECompositionEvent } from '@/lib/ime';
import { rankByQuery } from '@/lib/search/fuzzySearch';
import { useProjectPickerList } from '@/hooks/useProjectPickerList';
import { onNextFrame } from '@/lib/timing/onNextFrame';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useSessionDisplayStore } from '@/stores/useSessionDisplayStore';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { useProjectsInSidebarOrder } from './sidebar/list/useProjectsInSidebarOrder';

export function NewSessionProjectPicker() {
  const open = useSessionUIStore((state) => state.choosingSessionProject);
  return open ? <ProjectChoices /> : null;
}

function ProjectChoices() {
  const { t } = useI18n();
  const { currentTheme } = useThemeSystem();
  const projects = useProjectsInSidebarOrder(useProjectsStore((state) => state.projects));
  const showChat = useSessionDisplayStore((state) => state.showChatsSection);
  const focusSearch = useSessionDisplayStore((state) => state.focusProjectSearchOnNewSession);
  const [query, setQuery] = React.useState('');
  const [highlight, setHighlight] = React.useState(() => {
    const { newSessionDraft: draft, currentSessionId } = useSessionUIStore.getState();
    return (!currentSessionId && draft.open && draft.selectedProjectId) || useProjectsStore.getState().activeProjectId;
  });
  const choices: readonly DraftTargetProject[] = showChat
    ? [{ id: CHAT_DRAFT_PROJECT_ID, path: '', kind: 'chat', label: t('layout.mainTab.chat') }, ...projects]
    : projects;
  const visible = rankByQuery(choices, query, (project) => [getProjectDisplayLabel(project), project.path]);
  const selected = visible.find((project) => project.id === highlight)
    ?? visible.find((project) => project.kind !== 'chat');
  const list = useProjectPickerList(selected?.id);

  const choose = (project: DraftTargetProject) => {
    const { openNewSessionDraft } = useSessionUIStore.getState();
    if (project.kind === 'chat') {
      openNewSessionDraft({ target: 'chat' });
    } else {
      useProjectsStore.getState().setActiveProjectIdOnly(project.id);
      openNewSessionDraft({ selectedProjectId: project.id, directoryOverride: project.path });
    }
    onNextFrame(() => {
      const pill = document.querySelector<HTMLButtonElement>('[data-mobile-composer-pill] [data-composer-morph-prompt]');
      if (pill) pill.click();
      else focusChatInput();
    });
  };

  return (
    <Dialog open onOpenChange={(open) => {
      if (!open) useSessionUIStore.setState({ choosingSessionProject: false });
    }}>
      <DialogContent
        className="h-full max-w-sm gap-2 overflow-hidden p-2"
        initialFocus={focusSearch ? undefined : list}
        finalFocus={false}
      >
        <DialogTitle className="px-2 pt-1 pe-9">{t('chat.chatInput.chooseProject')}</DialogTitle>
        <Command shouldFilter={false} value={selected?.id ?? ''} onValueChange={setHighlight} className="min-h-0 flex-1">
          <CommandInput
            placeholder={t('chat.chatInput.draftPicker.searchProjects')}
            value={query}
            onValueChange={setQuery}
            onKeyDown={(event) => {
              if (isIMECompositionEvent(event)) event.stopPropagation();
            }}
          />
          <CommandPrimitive.List
            ref={list}
            tabIndex={-1}
            label={t('chat.chatInput.draftPicker.projectTitle')}
            className="min-h-0 flex-1 overflow-y-auto p-1 outline-none"
          >
            <CommandEmpty>{t('chat.chatInput.draftPicker.noProjectsFound')}</CommandEmpty>
            {visible.map((project) => (
              <CommandItem key={project.id} value={project.id} onSelect={() => choose(project)}>
                <ProjectLabel project={project} theme={currentTheme} />
              </CommandItem>
            ))}
          </CommandPrimitive.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
