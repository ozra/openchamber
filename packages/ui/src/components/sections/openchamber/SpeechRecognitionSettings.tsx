import { useEffect, useState, useCallback, useRef } from 'react';
import { useConfigStore } from '@/stores/useConfigStore';

import { Radio } from '@/components/ui/radio';
import { Button } from '@/components/ui/button';
import { Icon } from "@/components/icon/Icon";
import { SettingsSection, SettingsCheckboxRow, SettingsFieldRow, SettingsStackedField, SettingsChipGroup } from '@/components/sections/shared/SettingsSection';
import { cn } from '@/lib/utils';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { useI18n } from '@/lib/i18n';
import { useCustomServerAddress } from '@/hooks/useCustomServerAddress';
import { TranscriptionPromptField } from './TranscriptionPromptField';
import { TranscriptCorrectionRow } from './TranscriptCorrectionRow';
import { Spinner } from '@/components/ui/spinner';
import { VOICE_TEXT_INPUT_CLASS } from './CompatibleVoiceField';
import { SttKeyProviderField } from './KeyProviderField';
import { VoiceApiKeyField } from './VoiceApiKeyField';
import type { DictationModelState } from './useLocalTtsModels';

const LOCAL_STT_MODELS = [
    {
        id: 'parakeet-tdt-0.6b-v2-int8',
        labelKey: 'settings.voice.page.stt.model.parakeetV2',
        badgeKey: 'settings.voice.page.stt.badge.bestForEnglish',
        accuracy: 5,
        speed: 5,
        size: '460 MB',
        languageHint: false,
    },
    {
        id: 'parakeet-ultra-int8',
        labelKey: 'settings.voice.page.stt.model.parakeetUltra',
        badgeKey: 'settings.voice.page.stt.badge.bestForMultilingual',
        accuracy: 5,
        speed: 4,
        size: '485 MB',
        languageHint: false,
    },
    {
        id: 'parakeet-tdt-0.6b-v3-int8',
        labelKey: 'settings.voice.page.stt.model.parakeetV3',
        badgeKey: null,
        accuracy: 4,
        speed: 4,
        size: '465 MB',
        languageHint: false,
    },
    {
        id: 'whisper-large-v3-turbo-int8',
        labelKey: 'settings.voice.page.stt.model.whisperTurbo',
        badgeKey: null,
        accuracy: 4,
        speed: 1,
        size: '1 GB',
        languageHint: true,
    },
    {
        id: 'qwen3-asr-0.6b-int8',
        labelKey: 'settings.voice.page.stt.model.qwen3Asr',
        badgeKey: null,
        accuracy: 4,
        speed: 3,
        size: '1 GB',
        languageHint: true,
    },
    {
        id: 'whisper-tiny-int8',
        labelKey: 'settings.voice.page.stt.model.whisperTiny',
        badgeKey: null,
        accuracy: 2,
        speed: 4,
        size: '115 MB',
        languageHint: true,
    },
] as const;

const RatingBar = ({ value, label }: { value: number; label: string }) => (
    <span className="flex items-center gap-1.5" title={`${label}: ${value}/5`}>
        <span className="typography-micro text-muted-foreground">{label}</span>
        <span
            className="h-1.5 w-8 flex-shrink-0 overflow-hidden rounded-full bg-[var(--interactive-border)]"
            aria-hidden="true"
        >
            <span
                className="block h-full rounded-full bg-[var(--primary-base)]"
                style={{ width: `${(value / 5) * 100}%` }}
            />
        </span>
    </span>
);

const LocalModelPicker = ({
    savedModelId,
    onSelect,
}: {
    savedModelId: string;
    onSelect: (modelId: string) => void;
}) => {
    const { t } = useI18n();
    const tUnsafe = useCallback((key: string) => t(key as Parameters<typeof t>[0]), [t]);
    const [models, setModels] = useState<Map<string, DictationModelState>>(new Map());
    const [activeModelId, setActiveModelId] = useState<string | null>(null);
    const [requestingId, setRequestingId] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        try {
            const response = await runtimeFetch('/api/dictation/status', {
                query: { provider: 'local', localModel: savedModelId },
            });
            if (!response.ok) {
                return;
            }
            const data = await response.json();
            if (Array.isArray(data?.models)) {
                setModels(new Map(data.models.map((m: DictationModelState) => [m.id, m])));
            }
            setActiveModelId(data?.activeModel ?? null);
        } catch {
            return;
        }
    }, [savedModelId]);

    const selectedModelId = LOCAL_STT_MODELS.some((entry) => entry.id === savedModelId) ? savedModelId : activeModelId;

    useEffect(() => {
        void refresh();
    }, [refresh]);

    const anyDownloading = Array.from(models.values()).some((m) => m.downloading);
    useEffect(() => {
        if (!anyDownloading) {
            return;
        }
        const interval = setInterval(() => {
            void refresh();
        }, 2000);
        return () => clearInterval(interval);
    }, [anyDownloading, refresh]);

    const handleDownload = async (modelId: string) => {
        setRequestingId(modelId);
        try {
            await runtimeFetch(`/api/dictation/models/${encodeURIComponent(modelId)}/download`, {
                method: 'POST',
            });
            await refresh();
        } catch {
            return;
        } finally {
            setRequestingId(null);
        }
    };

    const handleDelete = async (modelId: string) => {
        setRequestingId(modelId);
        try {
            await runtimeFetch(`/api/dictation/models/${encodeURIComponent(modelId)}`, {
                method: 'DELETE',
            });
            await refresh();
        } catch {
            return;
        } finally {
            setRequestingId(null);
        }
    };

    return (
        <div
            role="radiogroup"
            aria-label={t('settings.voice.page.field.model')}
            className="grid w-full grid-cols-1 gap-2 @3xl:grid-cols-2"
        >
            {LOCAL_STT_MODELS.map((entry) => {
                const selected = selectedModelId === entry.id;
                const state = models.get(entry.id) ?? null;
                return (
                    <div
                        key={entry.id}
                        className={cn(
                            'flex items-start gap-2 rounded-lg px-3 py-2.5',
                            selected ? 'bg-interactive-selection text-interactive-selection-foreground' : 'oc-tile',
                        )}
                    >
                        <div
                            className="flex min-w-0 flex-1 cursor-pointer items-start gap-2"
                            role="button"
                            tabIndex={0}
                            onClick={() => onSelect(entry.id)}
                            onKeyDown={(e) => {
                                if (e.key === ' ' || e.key === 'Enter') {
                                    e.preventDefault();
                                    onSelect(entry.id);
                                }
                            }}
                        >
                            <div className="pt-0.5">
                                <Radio
                                    checked={selected}
                                    onChange={() => onSelect(entry.id)}
                                    ariaLabel={tUnsafe(entry.labelKey)}
                                />
                            </div>
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="typography-ui-label truncate text-foreground" title={tUnsafe(entry.labelKey)}>
                                    {tUnsafe(entry.labelKey)}
                                </div>
                                {entry.badgeKey ? (
                                    <span className="inline-block rounded-full bg-[var(--status-success)]/15 px-2 py-px text-[0.625rem] font-medium text-[var(--status-success)]">
                                        {tUnsafe(entry.badgeKey)}
                                    </span>
                                ) : null}
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    <RatingBar value={entry.accuracy} label={t('settings.voice.page.stt.meta.accuracy')} />
                                    <RatingBar value={entry.speed} label={t('settings.voice.page.stt.meta.speed')} />
                                    <span className="typography-micro tabular-nums text-muted-foreground">{entry.size}</span>
                                </div>
                                {state?.downloadError ? (
                                    <p className="typography-meta text-[var(--status-error)]">{state.downloadError}</p>
                                ) : null}
                            </div>
                        </div>
                        <div className="flex h-6 shrink-0 items-center gap-1">
                            {state?.installed ? (
                                <>
                                    <Icon
                                        name="checkbox-circle"
                                        className="h-4 w-4 flex-shrink-0 text-[var(--status-success)]"
                                        aria-label={t('settings.voice.page.stt.modelInstalled')}
                                    />
                                    <Button
                                        variant="ghost"
                                        size="xs"
                                        className="h-6 w-6 p-0 text-muted-foreground hover:text-[var(--status-error)]"
                                        disabled={requestingId === entry.id}
                                        onClick={() => { void handleDelete(entry.id); }}
                                        title={t('settings.voice.page.stt.modelDelete')}
                                        aria-label={t('settings.voice.page.stt.modelDelete')}
                                    >
                                        <Icon name="delete-bin" className="h-4 w-4" />
                                    </Button>
                                </>
                            ) : state?.downloading ? (
                                <span className="flex items-center gap-1.5">
                                    <Spinner className="h-3.5 w-3.5 text-muted-foreground" />
                                    <span className="typography-ui-compact tabular-nums text-muted-foreground">
                                        {typeof state.downloadProgress === 'number' ? `${state.downloadProgress}%` : ''}
                                    </span>
                                </span>
                            ) : (
                                <Button
                                    variant="ghost"
                                    size="xs"
                                    className="h-6 w-6 p-0"
                                    disabled={requestingId === entry.id}
                                    onClick={() => { void handleDownload(entry.id); }}
                                    title={t('settings.voice.page.stt.modelDownload')}
                                    aria-label={t('settings.voice.page.stt.modelDownload')}
                                >
                                    <Icon name="download" className="h-4 w-4" />
                                </Button>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

export function SpeechRecognitionSettings() {
    const { t } = useI18n();
    const sttProvider = useConfigStore((state) => state.sttProvider);
    const setSttProvider = useConfigStore((state) => state.setSttProvider);
    const sttServerUrl = useConfigStore((state) => state.sttServerUrl);
    const setSttServerUrl = useConfigStore((state) => state.setSttServerUrl);
    const sttModel = useConfigStore((state) => state.sttModel);
    const setSttModel = useConfigStore((state) => state.setSttModel);
    const sttEndpointPath = useConfigStore((state) => state.sttEndpointPath);
    const setSttEndpointPath = useConfigStore((state) => state.setSttEndpointPath);
    const sttLocalModel = useConfigStore((state) => state.sttLocalModel);
    const setSttLocalModel = useConfigStore((state) => state.setSttLocalModel);
    const sttLanguage = useConfigStore((state) => state.sttLanguage);
    const setSttLanguage = useConfigStore((state) => state.setSttLanguage);
    const dictationEnabled = useConfigStore((state) => state.dictationEnabled);
    const setDictationEnabled = useConfigStore((state) => state.setDictationEnabled);
    const dictationAutoSend = useConfigStore((state) => state.dictationAutoSend);
    const setDictationAutoSend = useConfigStore((state) => state.setDictationAutoSend);
    const sttUrlInputRef = useRef<HTMLInputElement>(null);
    const { committedUrl: committedSttUrl, commitUrl: setCommittedSttUrl } = useCustomServerAddress(sttServerUrl, sttUrlInputRef);

    return (
    <SettingsSection
        settingsItem="voice.speech-recognition"
        title={t('settings.voice.page.section.speechRecognition')}
        contentClassName="space-y-3"
    >
        <SettingsCheckboxRow
            checked={dictationEnabled}
            onChange={setDictationEnabled}
            label={t('settings.voice.page.field.enableVoiceInput')}
            ariaLabel={t('settings.voice.page.field.enableVoiceInputAria')}
        />
        <SettingsCheckboxRow
            checked={dictationAutoSend}
            onChange={setDictationAutoSend}
            label={t('settings.voice.page.field.dictationAutoSend')}
            ariaLabel={t('settings.voice.page.field.dictationAutoSendAria')}
            info={t('settings.voice.page.field.dictationAutoSendInfo')}
            settingsItem="voice.dictation-auto-send"
        />

        {dictationEnabled && (
            <>
                <SettingsFieldRow
                    label={t('settings.voice.page.field.provider')}
                    info={(
                        <ul className="space-y-1">
                            <li><strong>{t('settings.voice.page.provider.local')}</strong> {t('settings.voice.page.tooltip.sttLocal')}</li>
                            <li><strong>{t('settings.voice.page.provider.server')}</strong> {t('settings.voice.page.tooltip.sttServer')}</li>
                            <li><strong>{t('settings.voice.page.provider.nativeStreaming')}</strong> {t('settings.voice.page.tooltip.sttNativeStreaming')}</li>
                        </ul>
                    )}
                >
                    <SettingsChipGroup
                        value={sttProvider}
                        onChange={setSttProvider}
                        aria-label={t('settings.voice.page.field.provider')}
                        options={[
                            { value: 'local', label: t('settings.voice.page.provider.local') },
                            { value: 'openai-compatible', label: t('settings.voice.page.provider.server') },
                            { value: 'native-streaming', label: t('settings.voice.page.provider.nativeStreaming') },
                        ]}
                    />
                </SettingsFieldRow>

                {sttProvider === 'local' && (
                    <SettingsStackedField label={t('settings.voice.page.field.model')} controlClassName="max-w-none">
                        <LocalModelPicker savedModelId={sttLocalModel} onSelect={setSttLocalModel} />
                    </SettingsStackedField>
                )}

                {sttProvider === 'local' && LOCAL_STT_MODELS.find((entry) => entry.id === sttLocalModel)?.languageHint && (
                    <SettingsStackedField
                        label={t('settings.voice.page.field.language')}
                        info={t('settings.voice.page.field.sttLanguageHint')}
                        controlClassName="max-w-[8rem]"
                    >
                        <input
                            type="text"
                            value={sttLanguage}
                            onChange={(e) => setSttLanguage(e.target.value)}
                            placeholder="auto"
                            className={VOICE_TEXT_INPUT_CLASS}
                        />
                    </SettingsStackedField>
                )}

                {(sttProvider === 'openai-compatible' || sttProvider === 'native-streaming') && (
                    <div className="space-y-3">
                        <SettingsStackedField
                            label={(
                                <span className={cn(!sttServerUrl.trim() && 'text-[var(--status-error)]')}>
                                    {t('settings.voice.page.field.serverUrl')}
                                </span>
                            )}
                            info={sttProvider === 'native-streaming' ? t('settings.voice.page.tooltip.sttNativeStreaming') : t('settings.voice.page.field.sttServerUrlHint')}
                        >
                            <div className="relative w-full">
                                <input
                                    ref={sttUrlInputRef}
                                    type="text"
                                    value={sttServerUrl}
                                    onChange={(e) => setSttServerUrl(e.target.value)}
                                    onBlur={(e) => { if (document.activeElement !== e.currentTarget) setCommittedSttUrl(sttServerUrl); }}
                                    onKeyDown={(e) => { if (e.key === 'Enter') setCommittedSttUrl(sttServerUrl); }}
                                    placeholder="http://localhost:8001/v1"
                                    className={VOICE_TEXT_INPUT_CLASS}
                                />
                                {sttServerUrl && (
                                    <button
                                        type="button"
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => { setSttServerUrl(''); setCommittedSttUrl(''); }}
                                        className="absolute inset-e-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                                    >
                                        <Icon name="close" className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        </SettingsStackedField>
                        <SettingsStackedField
                            label={t('settings.voice.page.field.apiKey')}
                            description={t('settings.voice.page.field.apiKeyOptional')}
                        >
                            <VoiceApiKeyField kind="stt" />
                        </SettingsStackedField>
                        <SttKeyProviderField serverUrl={sttServerUrl} committedUrl={committedSttUrl} />
                        <SettingsStackedField label={t('settings.voice.page.field.model')}>
                            <input
                                type="text"
                                value={sttModel}
                                onChange={(e) => setSttModel(e.target.value)}
                                placeholder={sttProvider === 'native-streaming' ? 'auto' : 'deepdml/faster-whisper-large-v3-turbo-ct2'}
                                className={VOICE_TEXT_INPUT_CLASS}
                            />
                        </SettingsStackedField>
                        {sttProvider === 'openai-compatible' && (
                            <SettingsStackedField
                                settingsItem="voice.stt-endpoint-path"
                                label={t('settings.voice.page.field.endpointPath')}
                                info={t('settings.voice.page.field.endpointPathHint')}
                            >
                                <input
                                    type="text"
                                    value={sttEndpointPath}
                                    aria-label={t('settings.voice.page.field.endpointPath')}
                                    dir="ltr"
                                    onChange={(e) => setSttEndpointPath(e.target.value)}
                                    placeholder="/audio/transcriptions"
                                    className={VOICE_TEXT_INPUT_CLASS}
                                />
                            </SettingsStackedField>
                        )}
                        <SettingsStackedField
                            label={t('settings.voice.page.field.language')}
                            info={t('settings.voice.page.field.sttLanguageHint')}
                            controlClassName="max-w-[8rem]"
                        >
                            <input
                                type="text"
                                value={sttLanguage}
                                onChange={(e) => setSttLanguage(e.target.value)}
                                placeholder="auto"
                                className={VOICE_TEXT_INPUT_CLASS}
                            />
                        </SettingsStackedField>
                        {sttProvider === 'openai-compatible' && <TranscriptionPromptField />}
                    </div>
                )}

                <TranscriptCorrectionRow />
            </>
        )}
    </SettingsSection>
    );
}
