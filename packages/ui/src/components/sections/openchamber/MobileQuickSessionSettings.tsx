import React from 'react';
import { ProjectLabel, ProjectPickerSheet } from '@/components/chat/composer/ui/DraftTargetSelectors';
import { Icon } from '@/components/icon/Icon';
import {
  SETTINGS_OPTION_STACK_CLASS,
  SETTINGS_SELECT_ROW_TRIGGER_CLASS,
  SettingsCheckboxRow,
  SettingsFieldRow,
  SettingsSection,
} from '@/components/sections/shared/SettingsSection';
import { useProjectsInSidebarOrder } from '@/components/session/sidebar/list/useProjectsInSidebarOrder';
import { dropdownTriggerVariants } from '@/components/ui/dropdown-trigger';
import { useThemeSystem } from '@/contexts/useThemeSystem';
import { useI18n } from '@/lib/i18n';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useUIStore } from '@/stores/useUIStore';

export function MobileQuickSessionSettings() {
  const { t } = useI18n();
  const { currentTheme } = useThemeSystem();
  const [open, setOpen] = React.useState(false);
  const projects = useProjectsInSidebarOrder(useProjectsStore((state) => state.projects), open);
  const projectId = useUIStore((state) => state.mobileQuickProjectId);
  const showNew = useUIStore((state) => state.mobileQuickNewVisible);
  const showDictation = useUIStore((state) => state.mobileQuickDictationVisible);
  const project = projects.find((entry) => entry.id === projectId);
  const projectLabel = t('settings.quickSessions.project');

  return (
    <SettingsSection title={t('settings.quickSessions.title')} contentClassName="space-y-3">
      <SettingsFieldRow
        settingsItem="sessions.quick-project"
        label={projectLabel}
        info={t('settings.quickSessions.info')}
        description={!projects.length ? t('settings.projects.page.empty.noProjects') : undefined}
      >
        <button
          type="button"
          className={dropdownTriggerVariants({ size: 'touch', className: SETTINGS_SELECT_ROW_TRIGGER_CLASS })}
          aria-label={projectLabel}
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={!projects.length && !projectId}
          onClick={() => setOpen(true)}
        >
          {project ? <ProjectLabel project={project} theme={currentTheme} /> : (
            projectId ? t('settings.quickSessions.unavailable') : t('settings.quickSessions.choose')
          )}
          <Icon name="arrow-down-s" className="size-4" />
        </button>
        <ProjectPickerSheet
          open={open}
          onClose={() => setOpen(false)}
          projects={[{ id: '', path: '', label: t('settings.quickSessions.none') }, ...projects]}
          selectedProjectId={projectId}
          onSelectProject={(id) => useUIStore.getState().setMobileQuickProjectId(id)}
          theme={currentTheme}
          title={projectLabel}
          searchPlaceholder={t('settings.shared.projectSelector.searchPlaceholder')}
        />
      </SettingsFieldRow>
      <div className={SETTINGS_OPTION_STACK_CLASS}>
        <SettingsCheckboxRow
          settingsItem="sessions.quick-new"
          label={t('settings.quickSessions.new')}
          ariaLabel={t('settings.quickSessions.new')}
          checked={showNew}
          disabled={!project}
          onChange={(visible) => useUIStore.getState().setMobileQuickNewVisible(visible)}
        />
        <SettingsCheckboxRow
          settingsItem="sessions.quick-dictation"
          label={t('settings.quickSessions.dictation')}
          ariaLabel={t('settings.quickSessions.dictation')}
          checked={showDictation}
          disabled={!project}
          onChange={(visible) => useUIStore.getState().setMobileQuickDictationVisible(visible)}
        />
      </div>
    </SettingsSection>
  );
}
