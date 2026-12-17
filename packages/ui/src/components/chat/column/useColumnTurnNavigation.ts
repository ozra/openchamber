import React from 'react';
import { isOperatorChildSession } from '@/lib/sessionOperatorChild';
import { useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useUIStore } from '@/stores/useUIStore';
import { useChatTurnNavigation } from '../hooks/useChatTurnNavigation';
import type { useChatSurfaceMode } from '../useChatSurfaceMode';
import type { useChatTimelineController } from '../hooks/useChatTimelineController';
import { hasBlockingChatOverlay, useChatKeyboardNavigation } from './chatKeyboardNavigation';
import { useKeybind } from '@/hooks/useKeybind';
import type { MessageListHandle } from '../MessageList';
import type { TimelineRailMessageTarget } from '../components/timelineRail/TimelineRail';
import { requestReasoningReveal } from '../search/reasoningReveal';
import { usePromptRail } from './usePromptRail';

type ColumnTurnNavigation = ReturnType<typeof usePromptRail> & {
    navigation: ReturnType<typeof useChatTurnNavigation>;
    handlePromptNavigatorSelect: (turnId: string) => void;
    handleTimelineRailSelectMessage: (target: TimelineRailMessageTarget) => void;
    canLoadEarlierPrompts: boolean;
    showPromptNavigator: boolean;
    timelineRailRoom: boolean;
};

export const useColumnTurnNavigation = ({
    pinned,
    isMobile,
    chatSurfaceMode,
    isDesktopExpandedInput,
    currentSessionId,
    timelineController,
    scrollRef,
    messageListRef,
    onManualNavigation,
}: {
    pinned: boolean;
    isMobile: boolean;
    chatSurfaceMode: ReturnType<typeof useChatSurfaceMode>;
    isDesktopExpandedInput: boolean;
    currentSessionId: string | null;
    timelineController: ReturnType<typeof useChatTimelineController>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    messageListRef: React.RefObject<MessageListHandle | null>;
    onManualNavigation: () => void;
}): ColumnTurnNavigation => {
    const promptNavigatorEnabled = useUIStore((state) => state.promptNavigatorEnabled);
    const chatRailKind = useUIStore((state) => state.chatRailKind);
    const sessionPromptsAreOwn = useGlobalSessionsStore((state) => (
        currentSessionId ? isOperatorChildSession(state.entityById.get(currentSessionId)) : false
    ));
    const promptRail = usePromptRail({
        renderedMessages: timelineController.renderedMessages,
        turnIds: timelineController.turnIds,
        activeTurnId: timelineController.activeTurnId,
        sessionPromptsAreOwn,
    });
    const navigation = useChatTurnNavigation({
        sessionId: currentSessionId,
        turnIds: timelineController.turnIds,
        activeTurnId: timelineController.activeTurnId,
        promptTurnIds: promptRail.promptTurnIds,
        scrollToTurn: timelineController.scrollToTurn,
        scrollToMessage: timelineController.scrollToMessage,
        resumeToBottom: timelineController.resumeToBottomInstant,
    });
    const handlePromptNavigatorSelect = React.useCallback((turnId: string) => {
        void navigation.scrollToTurnId(turnId, { behavior: 'auto' });
    }, [navigation]);
    const handleTimelineRailSelectMessage = React.useCallback(({ turnId, messageId, reasoning, instructionId }: TimelineRailMessageTarget) => {
        requestReasoningReveal(reasoning ? messageId : null);
        const list = messageListRef.current;
        list?.revealFoldedMessage?.(messageId);
        onManualNavigation();
        if (list?.scrollToMessageId(messageId, { behavior: 'auto', instructionId })) return;
        if (turnId) void navigation.scrollToTurnId(turnId, { behavior: 'auto' });
        else void navigation.scrollToMessageId(messageId, { behavior: 'auto' });
    }, [messageListRef, navigation, onManualNavigation]);
    const canLoadEarlierPrompts = timelineController.historySignals.canLoadEarlier;
    const chatRailEnabled = (!isMobile || chatRailKind === 'timeline')
        && chatSurfaceMode !== 'mini-chat'
        && !isDesktopExpandedInput
        && promptNavigatorEnabled;
    const showPromptNavigator = chatRailEnabled
        && timelineController.turnIds.length > 0;
    const timelineRailRoom = chatRailEnabled && chatRailKind === 'timeline';

    React.useEffect(() => {
        if (!showPromptNavigator && !pinned) {
            useUIStore.getState().setPromptNavigatorPanelOpen(false);
        }
    }, [pinned, showPromptNavigator]);

    useChatKeyboardNavigation({ currentSessionId, isDesktopExpandedInput, navigation, scrollRef });

    useKeybind('scroll_chat_history_up', () => (
        hasBlockingChatOverlay() ? false : timelineController.scrollByViewportPage('up')
    ));
    useKeybind('scroll_chat_history_down', () => (
        hasBlockingChatOverlay() ? false : timelineController.scrollByViewportPage('down')
    ));

    return {
        ...promptRail,
        navigation,
        handlePromptNavigatorSelect,
        handleTimelineRailSelectMessage,
        canLoadEarlierPrompts,
        showPromptNavigator,
        timelineRailRoom,
    };
};
