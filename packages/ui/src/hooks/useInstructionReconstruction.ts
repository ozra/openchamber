import React from 'react';
import { reconstructionSchema, type PromptSelection, type Reconstruction } from '@/components/chat/timeline/instructionHistory';
import { runtimeFetch } from '@/lib/runtime-fetch';

const unavailable: Reconstruction = { source: 'unavailable' };

async function loadPrompt(session: string, query: PromptSelection, signal: AbortSignal): Promise<Reconstruction> {
    try {
        const response = await runtimeFetch(`/api/instruction-viewer/${encodeURIComponent(session)}`, { query, signal, cache: 'no-store' });
        if (!response.ok) return unavailable;
        return reconstructionSchema.safeParse(await response.json()).data ?? unavailable;
    } catch {
        return unavailable;
    }
}

type Snapshot = { scope: { session: string; endpoint: string } };

export function useInstructionReconstruction(snapshot: Snapshot | undefined, selection: PromptSelection | undefined) {
    const [prompt, setPrompt] = React.useState<{ snapshot: Snapshot; selection: PromptSelection; data: Reconstruction }>();
    React.useEffect(() => {
        if (!selection || !snapshot) {
            setPrompt(undefined);
            return;
        }
        const controller = new AbortController();
        void loadPrompt(snapshot.scope.session, selection, controller.signal).then(data => {
            if (!controller.signal.aborted) setPrompt({ snapshot, selection, data });
        });
        return () => controller.abort();
    }, [selection, snapshot]);
    return prompt && prompt.snapshot === snapshot && prompt.selection === selection ? prompt.data : unavailable;
}
