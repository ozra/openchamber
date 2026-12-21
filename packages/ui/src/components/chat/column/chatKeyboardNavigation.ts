import React from 'react';
import { isIMECompositionEvent } from '@/lib/ime';
import { shortcutRegistry } from '@/lib/shortcuts';
import { useUIStore } from '@/stores/useUIStore';
import type { useChatTurnNavigation } from '../hooks/useChatTurnNavigation';

const LOCAL_NAVIGATION_TARGETS = [
    'input',
    'select',
    'textarea',
    '[contenteditable="true"]',
    '[role="combobox"]',
    '[role="dialog"]',
    '[role="listbox"]',
    '[role="menu"]',
    '[role="menuitem"]',
    '[role="option"]',
    '[role="textbox"]',
    '[data-radix-popper-content-wrapper]',
].join(',');

const CHAT_NAVIGATION_IGNORED_TARGET_SELECTOR = `a[href],button,[role="button"],${LOCAL_NAVIGATION_TARGETS}`;

const LOCAL_PAGE_TARGETS = [
    LOCAL_NAVIGATION_TARGETS, '[contenteditable="plaintext-only"]', '.cm-editor', '[data-terminal-owner]', '[data-diff-virtual-root]',
    '[role="slider"]', '[role="spinbutton"]', '[role="tree"]',
].join(',');

export const ownsChatPageKey = (target: Element | null, scrollContainer: HTMLElement): boolean => {
    if (target?.closest(LOCAL_PAGE_TARGETS)) return false;
    const column = target?.closest('[data-chat-column]');
    if (column) return column === scrollContainer.closest('[data-chat-column]');
    return !target?.closest('[data-context-panel]') && !scrollContainer.closest('[data-chat-column="pinned"]');
};

const isHTMLElement = (target: EventTarget | null): target is HTMLElement => {
    return target instanceof HTMLElement;
};

export const shouldIgnoreChatNavigationTarget = (target: EventTarget | null): boolean => {
    if (!isHTMLElement(target)) {
        return false;
    }

    return Boolean(target.closest(CHAT_NAVIGATION_IGNORED_TARGET_SELECTOR));
};

const shouldIgnoreChatNavigationForFocus = (activeElement: Element | null, scrollContainer: HTMLElement | null): boolean => {
    if (typeof document === 'undefined') {
        return true;
    }

    if (!activeElement || activeElement === document.body || activeElement === document.documentElement) {
        return true;
    }

    if (shouldIgnoreChatNavigationTarget(activeElement)) {
        return true;
    }

    return !scrollContainer?.contains(activeElement);
};

export const hasBlockingChatOverlay = (): boolean => {
    const {
        isAboutDialogOpen,
        isCommandPaletteOpen,
        isFileContentSearchOpen,
        isHelpDialogOpen,
        isProjectActionsDialogOpen,
        isImagePreviewOpen,
        runOverviewKey,
        isSessionSwitcherOpen,
        isSettingsDialogOpen,
    } = useUIStore.getState();

    return isAboutDialogOpen
        || isCommandPaletteOpen
        || isFileContentSearchOpen
        || isHelpDialogOpen
        || isProjectActionsDialogOpen
        || isImagePreviewOpen
        || runOverviewKey !== null
        || isSessionSwitcherOpen
        || isSettingsDialogOpen;
};

export const useChatKeyboardNavigation = ({
    currentSessionId,
    isDesktopExpandedInput,
    navigation,
    scrollRef,
    pageChat,
}: {
    currentSessionId: string | null;
    isDesktopExpandedInput: boolean;
    navigation: ReturnType<typeof useChatTurnNavigation>;
    scrollRef: React.RefObject<HTMLDivElement | null>;
    pageChat?: (direction: 'up' | 'down') => boolean;
}): void => {
    React.useEffect(() => {
        if (typeof window === 'undefined' || !currentSessionId || isDesktopExpandedInput) {
            return;
        }

        const handleChatTurnKeyDown = (event: KeyboardEvent) => {
            if (event.defaultPrevented || isIMECompositionEvent(event)) {
                return;
            }

            const page = event.key === 'PageUp' || event.key === 'PageDown';
            if (!page && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
                return;
            }

            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
                return;
            }

            if (hasBlockingChatOverlay()) {
                return;
            }

            const scrollContainer = scrollRef.current;
            if (page) {
                if (!pageChat || !scrollContainer || shortcutRegistry.isSuspended()) return;
                if (!ownsChatPageKey(document.activeElement, scrollContainer)) return;
                if (pageChat(event.key === 'PageUp' ? 'up' : 'down')) event.preventDefault();
                return;
            }
            if (shouldIgnoreChatNavigationForFocus(document.activeElement, scrollContainer)) {
                return;
            }

            if (shouldIgnoreChatNavigationTarget(event.target)) {
                return;
            }

            event.preventDefault();
            const offset = event.key === 'ArrowUp' ? -1 : 1;
            void navigation.scrollByTurnOffset(offset, { resumePastEnd: false });
        };

        window.addEventListener('keydown', handleChatTurnKeyDown);
        return () => {
            window.removeEventListener('keydown', handleChatTurnKeyDown);
        };
    }, [currentSessionId, isDesktopExpandedInput, navigation, scrollRef, pageChat]);
};
