import React from 'react';
import { cn } from '@/lib/utils';
import { useConfigStore } from '@/stores/useConfigStore';
import { useChatSessionSelection } from './chatColumnSession';
import { useSelectionStore } from '@/sync/selection-store';
import { getAgentDisplayName } from './mobileControlsUtils';
import { useAgentColors } from '@/hooks/useAgentColors';
import { isAutoModel } from '@/lib/routing/autoModel';
import { Icon } from '@/components/icon/Icon';
import { useI18n } from '@/lib/i18n';
import { useAgentMissingFromCatalog } from './agentAvailability';
import { restingAgentColor } from '@/lib/agentColors';

interface MobileAgentButtonProps {
    onOpenAgentPanel: () => void;
    className?: string;
}

export const MobileAgentButton: React.FC<MobileAgentButtonProps> = ({ onOpenAgentPanel, className }) => {
    const getAgentColor = useAgentColors();
    const currentAgentName = useConfigStore((state) => state.currentAgentName);
    const currentProviderId = useConfigStore((state) => state.currentProviderId);
    const currentModelId = useConfigStore((state) => state.currentModelId);
    const getVisibleAgents = useConfigStore((state) => state.getVisibleAgents);
    const currentSessionId = useChatSessionSelection().sessionId;
    const sessionAgentName = useSelectionStore((state) =>
        currentSessionId ? state.getSessionAgentSelection(currentSessionId) : null
    );

    const agents = getVisibleAgents();
    const uiAgentName = currentSessionId ? (sessionAgentName || currentAgentName) : currentAgentName;
    const agentLabel = getAgentDisplayName(agents, uiAgentName);
    const agentColor = getAgentColor(uiAgentName);
    const agentUnavailable = useAgentMissingFromCatalog(uiAgentName);
    const { t } = useI18n();
    const unavailableText = agentUnavailable && uiAgentName
        ? t('chat.modelControls.agentUnavailable', { agent: uiAgentName })
        : undefined;

    if (isAutoModel(currentProviderId, currentModelId)) return null;

    return (
        <button
            type="button"
            onClick={onOpenAgentPanel}
            onMouseDown={(event) => event.preventDefault()}
            onPointerDownCapture={(event) => {
                if (event.pointerType === 'touch') event.preventDefault();
            }}
            className={cn(
                'inline-flex h-9 -my-[5px] min-h-0 min-w-0 items-stretch select-none',
                'rounded-lg',
                'typography-micro font-medium',
                'focus:outline-none hover:bg-[var(--interactive-hover)]',
                className
            )}
            style={unavailableText ? undefined : { color: restingAgentColor(agentColor.color) }}
            title={unavailableText ?? agentLabel}
            aria-label={unavailableText}
            aria-haspopup="dialog"
        >
            <span className={cn('flex h-full w-full min-w-0 items-center', unavailableText && 'gap-1 text-foreground')}>
                {unavailableText ? <Icon name="error-warning" className="size-3.5 flex-shrink-0 text-[var(--status-warning)]" /> : null}
                <span className="truncate">{agentLabel}</span>
            </span>
        </button>
    );
};
