import React from 'react';
import { RuntimeAPIContext } from '@/contexts/runtimeAPIContext';
import { useInstructionReconstruction } from '@/hooks/useInstructionReconstruction';
import { I18nContext } from '@/lib/i18n/react-context';
import { runtimeFetch } from '@/lib/runtime-fetch';
import { getRuntimeKey, subscribeRuntimeEndpointChanged } from '@/lib/runtime-switch';
import { useConfigStore } from '@/stores/useConfigStore';
import { useUIStore } from '@/stores/useUIStore';
import { useSelectionStore } from '@/sync/selection-store';
import type { ChatMessageEntry } from '@/components/chat/lib/turns/types';
import {
    instructionBlocks, baselineSchema, createInstructionProjection, promptSelection, reconstructionRow, type InstructionBaseline,
} from '@/components/chat/timeline/instructionHistory';

const unavailable: InstructionBaseline = { status: 'unavailable', orderKnown: false, rows: [] };

async function loadBaseline(session: string, signal: AbortSignal): Promise<InstructionBaseline> {
    try {
        const response = await runtimeFetch(`/api/instruction-viewer/${encodeURIComponent(session)}`, { signal, cache: 'no-store' });
        if (response.status === 401) return { ...unavailable, access: 'signIn' };
        if (response.status === 403) return { ...unavailable, access: 'forbidden' };
        if (!response.ok) return unavailable;
        return baselineSchema.safeParse(await response.json()).data ?? unavailable;
    } catch {
        return unavailable;
    }
}

export function useInstructionHistory(session: string, messages: ChatMessageEntry[]) {
    const enabled = useUIStore(state => state.showInstructionHistory);
    const t = React.useContext(I18nContext)?.t;
    const runtime = React.useContext(RuntimeAPIContext);
    const endpoint = React.useSyncExternalStore(subscribeRuntimeEndpointChanged, getRuntimeKey, getRuntimeKey);
    const reconnecting = useConfigStore(state => enabled && state.connectionPhase === 'reconnecting');
    const project = React.useMemo(() => enabled && t ? createInstructionProjection(t) : undefined, [enabled, t]);
    const epoch = React.useMemo(() => {
        if (!enabled) return;
        for (let i = messages.length - 1; i >= 0; i--) {
            const { info } = messages[i];
            if (info.role === 'compaction' && info.status === 'completed') return info.id;
        }
    }, [enabled, messages]);
    const started = enabled && messages.some(({ info }) => info.role === 'assistant');
    const active = !!project && !!session && messages.length > 0;
    const picked = useSelectionStore(state => active ? state.getSessionModelPick(session) : null);
    const provider = useConfigStore(state => active ? picked?.providerId ?? state.currentProviderId : null);
    const model = useConfigStore(state => active ? picked?.modelId ?? state.currentModelId : null);
    const pickedAgent = useSelectionStore(state => active ? state.sessionPickedAgents.get(session) : null);
    const agent = useConfigStore(state => active ? pickedAgent ?? state.currentAgentName : null);
    const selection = React.useMemo(() => promptSelection(provider, model, agent), [provider, model, agent]);
    const scope = React.useMemo(() => ({ endpoint, session, epoch }), [endpoint, session, epoch]);
    const [snapshot, setSnapshot] = React.useState<{ scope: typeof scope; data: InstructionBaseline }>();
    const vscode = runtime?.runtime.isVSCode;
    React.useEffect(() => {
        if (!active) {
            setSnapshot(undefined);
            return;
        }
        if (reconnecting || vscode) return;
        const controller = new AbortController();
        let confirmed = false;
        let denied = false;
        const saved = (event: Event) => {
            if (!(event instanceof window.CustomEvent) || event.detail?.settings?.showInstructionHistory !== true) return;
            confirmed = true;
            if (denied) {
                denied = false;
                void refresh(true);
            }
        };
        async function refresh(retried: boolean) {
            const data = await loadBaseline(scope.session, controller.signal);
            if (controller.signal.aborted) return;
            denied = data.access === 'forbidden' && !retried;
            if (!denied) window.removeEventListener('openchamber:settings-synced', saved);
            if (denied && confirmed) {
                denied = false;
                void refresh(true);
                return;
            }
            setSnapshot({ scope, data });
        }
        window.addEventListener('openchamber:settings-synced', saved);
        void refresh(false);
        return () => {
            controller.abort();
            window.removeEventListener('openchamber:settings-synced', saved);
        };
    }, [active, started, scope, reconnecting, vscode]);
    const prompt = useInstructionReconstruction(
        active && !reconnecting && !vscode && snapshot?.scope === scope ? snapshot : undefined, selection,
    );
    const baseline = React.useMemo(() => {
        if (!active || !t) return;
        const data = vscode ? unavailable : snapshot?.scope === scope ? snapshot.data : undefined;
        if (!data) return;
        return instructionBlocks(data, session, t, reconstructionRow(session, t, selection, prompt));
    }, [active, scope, session, snapshot, t, vscode, prompt, selection]);
    return { project, baseline };
}
