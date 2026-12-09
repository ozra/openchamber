import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Icon } from "@/components/icon/Icon";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n';
import { Spinner } from '@/components/ui/spinner';
import { VOICE_TEXT_INPUT_CLASS } from './CompatibleVoiceField';
import { LOCAL_TTS_MODEL_ID } from './useLocalTtsModels';
import type { DictationModelState, useLocalTtsModels } from './useLocalTtsModels';

const LocalTtsModelRow = ({
    model,
    requestingId,
    request,
    t,
}: {
    model: DictationModelState;
    requestingId: string | null;
    request: (modelId: string, method: 'POST' | 'DELETE') => Promise<void>;
    t: ReturnType<typeof useI18n>['t'];
}) => (
    <div className="flex items-center gap-2 py-1.5">
        <span className="typography-ui-label text-foreground">{model.description ?? model.id}</span>
        {model.installed ? (
            <>
                <Icon
                    name="checkbox-circle"
                    className="h-4 w-4 text-[var(--status-success)]"
                    aria-label={t('settings.voice.page.stt.modelInstalled')}
                />
                <Button
                    variant="ghost"
                    size="xs"
                    className="h-6 w-6 p-0 text-muted-foreground hover:text-[var(--status-error)]"
                    disabled={requestingId !== null}
                    onClick={() => { void request(model.id, 'DELETE'); }}
                    title={t('settings.voice.page.stt.modelDelete')}
                    aria-label={t('settings.voice.page.stt.modelDelete')}
                >
                    <Icon name="delete-bin" className="h-4 w-4" />
                </Button>
            </>
        ) : model.downloading ? (
            <span className="flex items-center gap-1.5">
                <Spinner className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="typography-ui-compact tabular-nums text-muted-foreground">
                    {typeof model.downloadProgress === 'number' ? `${model.downloadProgress}%` : ''}
                </span>
            </span>
        ) : (
            <Button
                variant="ghost"
                size="xs"
                className="h-6 w-6 p-0"
                disabled={requestingId !== null}
                onClick={() => { void request(model.id, 'POST'); }}
                title={t('settings.voice.page.stt.modelDownload')}
                aria-label={t('settings.voice.page.stt.modelDownload')}
            >
                <Icon name="download" className="h-4 w-4" />
            </Button>
        )}
        {model.downloadError ? (
            <span className="typography-meta text-[var(--status-error)]">{model.downloadError}</span>
        ) : null}
    </div>
);

export const LocalTtsModelStatus = ({ models, requestingId, request }: ReturnType<typeof useLocalTtsModels>) => {
    const { t } = useI18n();
    const [availableOpen, setAvailableOpen] = useState(false);
    const [filter, setFilter] = useState('');

    if (models.length === 0) {
        return null;
    }

    const inline: DictationModelState[] = [];
    const available: DictationModelState[] = [];
    for (const model of models) {
        if (model.id === LOCAL_TTS_MODEL_ID || model.installed || model.downloading || model.downloadError) {
            inline.push(model);
        } else {
            available.push(model);
        }
    }

    const query = filter.trim().toLowerCase();
    const filtered = query
        ? available.filter((m) =>
            (m.description ?? '').toLowerCase().includes(query) ||
            m.id.toLowerCase().includes(query))
        : available;

    return (
        <div className="flex flex-col">
            {inline.map((model) => (
                <LocalTtsModelRow
                    key={model.id}
                    model={model}
                    requestingId={requestingId}
                    request={request}
                    t={t}
                />
            ))}
            {available.length > 0 ? (
                <Collapsible open={availableOpen} onOpenChange={setAvailableOpen}>
                    <CollapsibleTrigger className="group flex w-full items-center justify-between py-1 hover:bg-transparent">
                        <div className="flex items-center gap-1.5 text-start">
                            <span className="typography-ui-label font-normal text-foreground">
                                {t('settings.voice.page.localTts.availableToDownload')}
                            </span>
                            <span className="typography-micro text-muted-foreground">
                                ({available.length})
                            </span>
                        </div>
                        <Icon
                            name={availableOpen ? 'arrow-down-s' : 'arrow-right-s'}
                            className="h-4 w-4 text-muted-foreground transition-colors group-hover:text-foreground"
                        />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="pt-1">
                        <input
                            type="text"
                            value={filter}
                            onChange={(e) => setFilter(e.target.value)}
                            placeholder={t('settings.voice.page.localTts.filterPlaceholder')}
                            aria-label={t('settings.voice.page.localTts.filterPlaceholder')}
                            className={cn(VOICE_TEXT_INPUT_CLASS, 'mb-1')}
                        />
                        {filtered.length === 0 ? (
                            <div className="typography-meta py-1.5 text-muted-foreground">
                                {t('settings.voice.page.localTts.filterNoMatch')}
                            </div>
                        ) : (
                            filtered.map((model) => (
                                <LocalTtsModelRow
                                    key={model.id}
                                    model={model}
                                    requestingId={requestingId}
                                    request={request}
                                    t={t}
                                />
                            ))
                        )}
                    </CollapsibleContent>
                </Collapsible>
            ) : null}
        </div>
    );
};
