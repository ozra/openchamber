import React from 'react';
import { Icon } from '@/components/icon/Icon';
import {
    SettingsStackedField,
    SETTINGS_ICON_BUTTON_CLASS,
    SETTINGS_NUMBER_STEPPER_ROW_CLASS,
    SETTINGS_NUMBER_UNIT_CLASS,
    SETTINGS_NUMBER_INPUT_CLASS,
} from '@/components/sections/shared/SettingsSection';
import { Button } from '@/components/ui/button';
import { NumberInput } from '@/components/ui/number-input';
import { useI18n } from '@/lib/i18n';
import { MOBILE_ZOOM } from '@/lib/mobileZoom';
import { useUIStore } from '@/stores/useUIStore';

export const MobileZoomField: React.FC = () => {
    const { t } = useI18n();
    const mobileZoom = useUIStore(state => state.mobileZoom);
    const setMobileZoom = useUIStore(state => state.setMobileZoom);

    return (
        <SettingsStackedField
            label={t('settings.openchamber.visual.field.mobileZoom')}
            info={t('settings.openchamber.visual.field.mobileZoomInfo')}
            settingsItem="appearance.mobile-zoom"
        >
            <div role="group" aria-label={t('settings.openchamber.visual.field.mobileZoom')} className={`${SETTINGS_NUMBER_STEPPER_ROW_CLASS} flex-wrap`}>
                <NumberInput
                    value={mobileZoom}
                    onValueChange={setMobileZoom}
                    min={MOBILE_ZOOM.min}
                    max={MOBILE_ZOOM.max}
                    step={MOBILE_ZOOM.step}
                    className="min-w-[5ch]"
                />
                <span className={SETTINGS_NUMBER_UNIT_CLASS}>%</span>
                <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setMobileZoom(MOBILE_ZOOM.default)}
                    disabled={mobileZoom === MOBILE_ZOOM.default}
                    className={SETTINGS_ICON_BUTTON_CLASS}
                    aria-label={t('settings.openchamber.visual.actions.resetMobileZoomAria')}
                    title={t('settings.common.actions.reset')}
                >
                    <Icon name="restart" className="h-3.5 w-3.5" />
                </Button>
            </div>
        </SettingsStackedField>
    );
};

export const DensityFields: React.FC = () => {
    const { t } = useI18n();
    const padding = useUIStore(state => state.padding);
    const setPadding = useUIStore(state => state.setPadding);
    const relativeLineDensity = useUIStore(state => state.relativeLineDensity);
    const setRelativeLineDensity = useUIStore(state => state.setRelativeLineDensity);

    return (
        <>
            <SettingsStackedField
                label={t('settings.openchamber.visual.field.spacingDensity')}
                info={t('settings.openchamber.visual.field.spacingDensityInfo')}
                settingsItem="appearance.spacing-density"
                controlClassName="w-full"
            >
                <div className={SETTINGS_NUMBER_STEPPER_ROW_CLASS}>
                    <NumberInput
                        value={padding}
                        onValueChange={setPadding}
                        editableOnMobile
                        deferExternalValueWhileFocused
                        min={25}
                        max={200}
                        step={1}
                        className={SETTINGS_NUMBER_INPUT_CLASS}
                        aria-label={t('settings.openchamber.visual.field.spacingDensity')}
                    />
                    <span className={SETTINGS_NUMBER_UNIT_CLASS}>%</span>
                    <Button size="sm"
                        type="button"
                        variant="ghost"
                        onClick={() => setPadding(100)}
                        disabled={padding === 100}
                        className={SETTINGS_ICON_BUTTON_CLASS}
                        aria-label={t('settings.openchamber.visual.actions.resetSpacingAria')}
                        title={t('settings.common.actions.reset')}
                    >
                        <Icon name="restart" className="h-3.5 w-3.5" />
                    </Button>
                </div>
            </SettingsStackedField>
            <SettingsStackedField
                label={t('settings.openchamber.visual.field.relativeLineDensity')}
                info={t('settings.openchamber.visual.field.relativeLineDensityInfo')}
                settingsItem="appearance.relative-line-density"
                controlClassName="w-full"
            >
                <div className={SETTINGS_NUMBER_STEPPER_ROW_CLASS}>
                    <NumberInput
                        value={relativeLineDensity}
                        onValueChange={setRelativeLineDensity}
                        editableOnMobile
                        deferExternalValueWhileFocused
                        min={75}
                        max={125}
                        step={1}
                        className={SETTINGS_NUMBER_INPUT_CLASS}
                        aria-label={t('settings.openchamber.visual.field.relativeLineDensity')}
                    />
                    <span className={SETTINGS_NUMBER_UNIT_CLASS}>%</span>
                    <Button size="sm"
                        type="button"
                        variant="ghost"
                        onClick={() => setRelativeLineDensity(100)}
                        disabled={relativeLineDensity === 100}
                        className={SETTINGS_ICON_BUTTON_CLASS}
                        aria-label={t('settings.openchamber.visual.actions.resetRelativeLineDensityAria')}
                        title={t('settings.common.actions.reset')}
                    >
                        <Icon name="restart" className="h-3.5 w-3.5" />
                    </Button>
                </div>
            </SettingsStackedField>
        </>
    );
};
