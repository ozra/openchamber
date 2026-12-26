import { MOBILE_TIMELINE_WIDTH } from '@/components/chat/components/timelineRail/chatRailKind';
import { Icon } from '@/components/icon/Icon';
import {
  SETTINGS_ICON_BUTTON_CLASS,
  SETTINGS_NUMBER_INPUT_CLASS,
  SETTINGS_NUMBER_STEPPER_ROW_CLASS,
  SETTINGS_NUMBER_UNIT_CLASS,
  SettingsChipGroup,
  SettingsFieldRow,
} from '@/components/sections/shared/SettingsSection';
import { Button } from '@/components/ui/button';
import { NumberInput } from '@/components/ui/number-input';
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
  const mobileTimelineWidth = useUIStore((state) => state.mobileTimelineWidth);
  const setMobileTimelineWidth = useUIStore((state) => state.setMobileTimelineWidth);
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
      {isMobile ? (
        <SettingsFieldRow
          className="ps-6"
          label={t('settings.openchamber.visual.field.mobileTimelineWidth')}
          info={t('settings.openchamber.visual.field.mobileTimelineWidthInfo')}
          settingsItem="chat.mobile-timeline-width"
        >
          <div className={SETTINGS_NUMBER_STEPPER_ROW_CLASS}>
            <NumberInput
              value={mobileTimelineWidth}
              onValueChange={setMobileTimelineWidth}
              editableOnMobile
              deferExternalValueWhileFocused
              min={MOBILE_TIMELINE_WIDTH.min}
              max={MOBILE_TIMELINE_WIDTH.max}
              step={1}
              className={SETTINGS_NUMBER_INPUT_CLASS}
              aria-label={t('settings.openchamber.visual.field.mobileTimelineWidth')}
            />
            <span className={SETTINGS_NUMBER_UNIT_CLASS}>px</span>
            <Button
              size="sm"
              type="button"
              variant="ghost"
              onClick={() => setMobileTimelineWidth(MOBILE_TIMELINE_WIDTH.default)}
              disabled={mobileTimelineWidth === MOBILE_TIMELINE_WIDTH.default}
              className={SETTINGS_ICON_BUTTON_CLASS}
              aria-label={t('settings.openchamber.visual.actions.resetMobileTimelineWidthAria')}
              title={t('settings.common.actions.reset')}
            >
              <Icon name="restart" className="size-3.5" />
            </Button>
          </div>
        </SettingsFieldRow>
      ) : (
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
