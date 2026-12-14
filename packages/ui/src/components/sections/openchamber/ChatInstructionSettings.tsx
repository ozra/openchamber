import { SettingsCheckboxRow } from '@/components/sections/shared/SettingsSection';
import { useI18n } from '@/lib/i18n';
import { useUIStore } from '@/stores/useUIStore';

export function ChatInstructionSettings({ isVSCode }: { isVSCode: boolean }) {
  const { t } = useI18n();
  const showInstructionHistory = useUIStore((state) => state.showInstructionHistory);
  const allowChatFileEditing = useUIStore((state) => state.allowChatFileEditing);
  const allowPrivilegedChatFileEditing = useUIStore((state) => state.allowPrivilegedChatFileEditing);
  const setShowInstructionHistory = useUIStore((state) => state.setShowInstructionHistory);
  const setAllowChatFileEditing = useUIStore((state) => state.setAllowChatFileEditing);
  const setAllowPrivilegedChatFileEditing = useUIStore((state) => state.setAllowPrivilegedChatFileEditing);
  return (
    <>
      <SettingsCheckboxRow
        checked={showInstructionHistory}
        onChange={setShowInstructionHistory}
        label={t('settings.openchamber.visual.field.showInstructionHistory')}
        ariaLabel={t('settings.openchamber.visual.field.showInstructionHistory')}
        description={t('settings.openchamber.visual.field.showInstructionHistoryDescription')}
        settingsItem="chat.instruction-history"
      />
      {isVSCode ? null : (
        <>
          <SettingsCheckboxRow
            checked={allowChatFileEditing}
            onChange={(enabled) => {
              if (!enabled) setAllowPrivilegedChatFileEditing(false);
              setAllowChatFileEditing(enabled);
            }}
            label={t('settings.openchamber.visual.field.allowChatFileEditing')}
            ariaLabel={t('settings.openchamber.visual.field.allowChatFileEditing')}
            description={t('settings.openchamber.visual.field.allowChatFileEditingDescription')}
            settingsItem="chat.file-editing"
          />
          <SettingsCheckboxRow
            checked={allowChatFileEditing && allowPrivilegedChatFileEditing}
            disabled={!allowChatFileEditing}
            onChange={setAllowPrivilegedChatFileEditing}
            label={t('settings.openchamber.visual.field.allowPrivilegedChatFileEditing')}
            ariaLabel={t('settings.openchamber.visual.field.allowPrivilegedChatFileEditing')}
            description={t('settings.openchamber.visual.field.allowPrivilegedChatFileEditingDescription')}
            settingsItem="chat.privileged-file-editing"
          />
        </>
      )}
    </>
  );
}
