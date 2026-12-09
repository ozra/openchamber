import { useEffect, useState, useCallback } from 'react';
import { runtimeFetch } from '@/lib/runtime-fetch';

export interface DictationModelState {
    id: string;
    description?: string;
    installed: boolean;
    downloading: boolean;
    downloadProgress: number | null;
    downloadError: string | null;
}

const KOKORO_VOICE_OPTIONS = [
    { id: 0, label: 'Alloy (af)' },
    { id: 1, label: 'Bella (af)' },
    { id: 2, label: 'Nicole (af)' },
    { id: 3, label: 'Sarah (af)' },
    { id: 4, label: 'Sky (af)' },
    { id: 5, label: 'Adam (am)' },
    { id: 6, label: 'Michael (am)' },
    { id: 7, label: 'Emma (bf)' },
    { id: 8, label: 'Isabella (bf)' },
    { id: 9, label: 'George (bm)' },
    { id: 10, label: 'Lewis (bm)' },
];

export const LOCAL_TTS_MODEL_ID = 'kokoro-en-v0_19';

const KOKORO_MULTI_LANG_MODEL_ID = 'kokoro-multi-lang-v1_1';
const KOKORO_MULTI_LANG_VOICE_OPTIONS = [
    { id: 0, label: 'Maple (af)' },
    { id: 1, label: 'Sol (af)' },
    { id: 2, label: 'Vale (bf)' },
    { id: 3, label: 'Xiaoxiao (zf)' },
    { id: 58, label: 'Yunxi (zm)' },
];

interface LocalTtsVoiceOption {
    modelId: string;
    speakerId: number;
    label: string;
}

export const localTtsVoiceKey = (modelId: string, speakerId: number): string => `${modelId}:${speakerId}`;

export const useLocalTtsModels = () => {
    const [models, setModels] = useState<DictationModelState[]>([]);
    const [requestingId, setRequestingId] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        try {
            const response = await runtimeFetch('/api/dictation/status', { query: { provider: 'local' } });
            if (!response.ok) {
                return;
            }
            const data = await response.json();
            if (Array.isArray(data?.ttsModels)) {
                setModels(data.ttsModels);
            }
        } catch {
            return;
        }
    }, []);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    const anyDownloading = models.some((model) => model.downloading);
    useEffect(() => {
        if (!anyDownloading) {
            return;
        }
        const interval = setInterval(() => {
            void refresh();
        }, 2000);
        return () => clearInterval(interval);
    }, [anyDownloading, refresh]);

    const request = useCallback(async (modelId: string, method: 'POST' | 'DELETE') => {
        setRequestingId(modelId);
        try {
            const path = method === 'POST'
                ? `/api/dictation/models/${modelId}/download`
                : `/api/dictation/models/${modelId}`;
            await runtimeFetch(path, { method });
            await refresh();
        } catch {
            return;
        } finally {
            setRequestingId(null);
        }
    }, [refresh]);

    return { models, requestingId, request, refresh };
};

export const buildLocalTtsVoiceOptions = (models: DictationModelState[]): LocalTtsVoiceOption[] => {
    const options: LocalTtsVoiceOption[] = KOKORO_VOICE_OPTIONS.map((voice) => ({
        modelId: LOCAL_TTS_MODEL_ID,
        speakerId: voice.id,
        label: voice.label,
    }));
    for (const model of models) {
        if (model.id === LOCAL_TTS_MODEL_ID || !model.installed) continue;
        if (model.id === KOKORO_MULTI_LANG_MODEL_ID) {
            for (const voice of KOKORO_MULTI_LANG_VOICE_OPTIONS) {
                options.push({ modelId: model.id, speakerId: voice.id, label: `${voice.label} · Kokoro zh/en` });
            }
            continue;
        }
        options.push({ modelId: model.id, speakerId: 0, label: model.description ?? model.id });
    }
    return options;
};
