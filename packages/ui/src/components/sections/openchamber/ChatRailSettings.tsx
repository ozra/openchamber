import { SettingsChipGroup, SettingsFieldRow } from '@/components/sections/shared/SettingsSection';
import { useDeviceInfo } from '@/lib/device';
import { useI18n } from '@/lib/i18n';
import { updateDesktopSettings } from '@/lib/persistence';
import { useUIStore } from '@/stores/useUIStore';

const RAIL_OPTIONS = ['timeline', 'prompt', 'off'] as const;
const MOBILE_RAIL_OPTIONS = ['timeline', 'off'] as const;
const MAP_OPTIONS = ['always', 'whenRoom', 'off'] as const;

export function ChatRailSettings() {
  const { isMobile } = useDeviceInfo();
  const { t } = useI18n();
  const promptNavigatorEnabled = useUIStore((state) => state.promptNavigatorEnabled);
  const setPromptNavigatorEnabled = useUIStore((state) => state.setPromptNavigatorEnabled);
  const chatRailKind = useUIStore((state) => state.chatRailKind);
  const setChatRailKind = useUIStore((state) => state.setChatRailKind);
  const conversationMapVisibility = useUIStore((state) => state.conversationMapVisibility);
  const setConversationMapVisibility = useUIStore((state) => state.setConversationMapVisibility);

  return (
    <>
      <SettingsFieldRow
        label={t('settings.openchamber.visual.field.chatRail')}
        settingsItem="chat.prompt-navigator"
      >
        <SettingsChipGroup
          value={promptNavigatorEnabled && (!isMobile || chatRailKind === 'timeline') ? chatRailKind : 'off'}
          options={(isMobile ? MOBILE_RAIL_OPTIONS : RAIL_OPTIONS).map((value) => ({ value, label: t(`settings.openchamber.visual.option.chatRail.${value}.label`) }))}
          onChange={(value) => {
            if (value === 'off') {
              setPromptNavigatorEnabled(false);
              return;
            }
            setChatRailKind(value);
            setPromptNavigatorEnabled(true);
          }}
          aria-label={t('settings.openchamber.visual.field.chatRailAria')}
        />
      </SettingsFieldRow>
      {isMobile ? null : (
        <SettingsFieldRow
          className="ps-6"
          label={t('settings.openchamber.visual.field.conversationMapVisibility')}
          info={t('settings.openchamber.visual.field.conversationMapVisibilityInfo')}
          settingsItem="chat.conversation-map"
        >
          <SettingsChipGroup
            value={conversationMapVisibility}
            options={MAP_OPTIONS.map((value) => ({ value, label: t(`settings.openchamber.visual.option.conversationMapVisibility.${value}.label`) }))}
            onChange={(value) => {
              setConversationMapVisibility(value);
              void updateDesktopSettings({ conversationMapVisibility: value });
            }}
            aria-label={t('settings.openchamber.visual.field.conversationMapVisibilityAria')}
          />
        </SettingsFieldRow>
      )}
    </>
  );
}
