import React from 'react';
import type { TimelineListHandle } from '@/hooks/useChatTimelineScroll';
import { useLatestRef } from '@/hooks/useLatestRef';

import { isReasoningRevealTarget } from '../search/reasoningReveal';
import {
    captureMessageViewportAnchor,
    type MessageViewportAnchor,
    type ViewportAnchorAlignment,
} from '../lib/scroll/messageViewportAnchor';
import type { ChatMessageEntry } from '../lib/turns/types';
import type { MessageListHandle, RenderEntry, RenderRow } from './types';
import type { UnreadReplyRow } from '../lib/turns/unreadReply';
import type { useTimelineRowIndexes } from './useTimelineRowIndexes';
import { useNavigationSettle } from './useNavigationSettle';
import { findRailTarget, revealRailTarget } from './railTarget';

export const useMessageListHandle = (
    ref: React.ForwardedRef<MessageListHandle>,
    {
        sessionKey,
        listRef,
        rows,
        allEntries,
        messages,
        indexes,
        expandTurnActivity,
        unreadReply,
    }: {
        sessionKey: string;
        listRef: React.RefObject<TimelineListHandle | null>;
        rows: readonly RenderRow[];
        allEntries: readonly RenderEntry[];
        messages: readonly ChatMessageEntry[];
        indexes: ReturnType<typeof useTimelineRowIndexes>;
        expandTurnActivity: (turnId: string) => boolean;
        unreadReply: UnreadReplyRow | null;
    },
) => {
    const { messageIndexMap, turnIndexMap, rowIndexByKey, foldKeysByMessageId, turnByAssistantMessageId } = indexes;

    const resolveScrollContainer = React.useCallback((): HTMLElement | null => {
        return listRef.current?.getScrollableNode() ?? null;
    }, [listRef]);

    const committedTimelineRef = React.useRef({ allEntries, rows });
    const [timelineListeners] = React.useState(() => new Set<() => void>());
    React.useLayoutEffect(() => {
        committedTimelineRef.current = { allEntries, rows };
        for (const listener of timelineListeners) listener();
    }, [allEntries, rows, messages, timelineListeners]);

    const anchorRowIndex = React.useCallback((anchor: MessageViewportAnchor): number | undefined => {
        return (anchor.rowKey === undefined ? undefined : rowIndexByKey.get(anchor.rowKey))
            ?? (anchor.slice ? rowIndexByKey.get(`step:${anchor.messageId}:${anchor.slice}`) : undefined)
            ?? messageIndexMap.get(anchor.messageId);
    }, [messageIndexMap, rowIndexByKey]);

    const revealFoldedMessage = React.useCallback((messageId: string, partId?: string): boolean => {
        const keys = [...(foldKeysByMessageId.get(messageId) ?? [])];
        const turnId = isReasoningRevealTarget(messageId) ? turnByAssistantMessageId.get(messageId) : undefined;
        if (turnId && !keys.includes(turnId)) keys.push(turnId);
        let revealed = false;
        for (const key of keys) {
            if (partId && (key.startsWith('group:') || key.startsWith('all:group:'))) {
                const index = rowIndexByKey.get(key.replace(/^all:/, ''));
                const group = index === undefined ? undefined : rows[index];
                if (group?.kind !== 'turn-group' || !group.parts.some(part => part.id === partId)) continue;
            }
            revealed = expandTurnActivity(key) || revealed;
        }
        return revealed;
    }, [foldKeysByMessageId, expandTurnActivity, turnByAssistantMessageId, rowIndexByKey, rows]);

    const findMessageElement = React.useCallback((messageId: string): HTMLElement | null => {
        const container = resolveScrollContainer();
        if (!container) {
            return null;
        }
        if (isReasoningRevealTarget(messageId)) {
            const reasoning = container.querySelector<HTMLElement>(`[data-reasoning-message-id="${messageId}"]:has(> [aria-expanded])`);
            if (reasoning) return reasoning;
        }
        return container.querySelector(`[data-message-id="${messageId}"]:not([data-message-slice])`)
            ?? container.querySelector(`[data-folded-message-id="${messageId}"]`)
            ?? container.querySelector(`[data-reasoning-block-id="notice:${CSS.escape(messageId)}"]`);
    }, [resolveScrollContainer]);

    const findAnchorElement = React.useCallback((anchor: MessageViewportAnchor): HTMLElement | null => {
        const row = anchor.rowKey === undefined ? null : resolveScrollContainer()?.querySelector<HTMLElement>(`[data-list-row="${CSS.escape(anchor.rowKey)}"]`);
        if (row) return row;
        return anchor.slice && rowIndexByKey.has(`step:${anchor.messageId}:${anchor.slice}`)
            ? resolveScrollContainer()?.querySelector<HTMLElement>(`[data-message-id="${anchor.messageId}"][data-message-slice="${anchor.slice}"]`) ?? null
            : findMessageElement(anchor.messageId);
    }, [findMessageElement, resolveScrollContainer, rowIndexByKey]);

    const scrollHistoryIndexIntoView = React.useCallback((index: number) => {
        if (index < 0 || index >= rows.length) {
            return false;
        }

        const list = listRef.current;
        if (!list) {
            return false;
        }

        void list.scrollToIndex({ index, animated: false, viewPosition: 0 });
        return true;
    }, [listRef, rows.length]);

    const { cancelNavigationRef, settleNavigationTarget } = useNavigationSettle(sessionKey, resolveScrollContainer);
    const railNavigation = useLatestRef(React.useMemo(
        () => ({ indexes, revealFoldedMessage, scrollHistoryIndexIntoView }),
        [indexes, revealFoldedMessage, scrollHistoryIndexIntoView],
    ));

    const scrollMessageElementIntoView = React.useCallback((messageId: string, behavior: ScrollBehavior = 'auto') => {
        const container = resolveScrollContainer();
        if (!container) {
            return false;
        }
        const messageElement = findMessageElement(messageId);
        if (!messageElement) {
            return false;
        }

        const containerRect = container.getBoundingClientRect();
        const messageRect = messageElement.getBoundingClientRect();
        const offset = 50;
        const top = messageRect.top - containerRect.top + container.scrollTop - offset;
        container.scrollTo({ top, behavior });
        return true;
    }, [findMessageElement, resolveScrollContainer]);

    const alignViewportAnchor = React.useCallback((anchor: MessageViewportAnchor): ViewportAnchorAlignment => {
        const index = anchorRowIndex(anchor);
        const container = resolveScrollContainer();
        if (index === undefined || !container) {
            return 'missing';
        }
        if (anchor.rowKey === undefined && revealFoldedMessage(anchor.messageId)) {
            scrollHistoryIndexIntoView(index);
            return 'moved';
        }

        const element = findAnchorElement(anchor);
        if (!element) {
            return scrollHistoryIndexIntoView(index) ? 'moved' : 'missing';
        }
        const delta = element.getBoundingClientRect().top
            - container.getBoundingClientRect().top
            - anchor.offsetTop;
        if (Math.abs(delta) <= 0.5) {
            return 'aligned';
        }
        const before = container.scrollTop;
        container.scrollTop += delta;
        return Math.abs(container.scrollTop - before) < 0.5 ? 'aligned' : 'moved';
    }, [anchorRowIndex, findAnchorElement, resolveScrollContainer, revealFoldedMessage, scrollHistoryIndexIntoView]);

    React.useLayoutEffect(() => {
        if (!ref) {
            return;
        }

        const handle: MessageListHandle = {
            scrollToTurnId: (turnId: string, options?: { behavior?: ScrollBehavior }) => {
                cancelNavigationRef.current?.();
                const behavior = options?.behavior ?? 'auto';
                const index = turnIndexMap.get(turnId);
                if (index === undefined) {
                    return false;
                }

                const container = resolveScrollContainer();
                if (!container) {
                    return false;
                }
                revealFoldedMessage(turnId);
                const findTurnElement = () => container.querySelector<HTMLElement>(`[data-turn-id="${turnId}"]`);
                const turnElement = findTurnElement();
                if (turnElement) {
                    turnElement.scrollIntoView({ behavior, block: 'start' });
                    if (behavior !== 'smooth') settleNavigationTarget(findTurnElement, 0);
                    return true;
                }

                if (!scrollHistoryIndexIntoView(index)) {
                    return false;
                }
                if (behavior !== 'smooth') settleNavigationTarget(findTurnElement, 0);
                return true;
            },

            scrollToMessageId: (messageId, options) => {
                cancelNavigationRef.current?.();
                const behavior = options?.behavior ?? 'auto';
                const index = messageIndexMap.get(messageId);
                if (index === undefined) {
                    return false;
                }

                revealFoldedMessage(messageId, options?.rail?.partId);
                if (options?.rail) {
                    const container = resolveScrollContainer();
                    if (!container) return false;
                    const { partId } = options.rail;
                    let previous = railNavigation.current;
                    let revealed: HTMLElement | null = null;
                    let jumped: number | undefined;
                    const locate = () => {
                        const current = railNavigation.current;
                        if (revealed && container.contains(revealed) && current === previous) return revealed;
                        const changed = current !== previous;
                        if (changed) {
                            previous = current;
                            current.revealFoldedMessage(messageId, partId);
                        }
                        const element = findRailTarget(container, messageId, partId);
                        if (element && element !== revealed) {
                            revealed = element;
                            revealRailTarget(element);
                        }
                        if (!element && (changed || jumped === undefined)) {
                            const next = (partId === undefined ? undefined : current.indexes.partRowIndex(messageId, partId))
                                ?? current.indexes.messageIndexMap.get(messageId);
                            if (next !== undefined && jumped !== next) {
                                jumped = next;
                                current.scrollHistoryIndexIntoView(next);
                            }
                        }
                        return element;
                    };
                    settleNavigationTarget(locate, 50);
                    return true;
                }
                const didScroll = scrollMessageElementIntoView(messageId, behavior)
                    || scrollHistoryIndexIntoView(index);
                if (didScroll && behavior !== 'smooth') {
                    settleNavigationTarget(() => findMessageElement(messageId), 50);
                }
                return didScroll;
            },

            holdViewportAnchor: (anchor) => {
                settleNavigationTarget(() => findAnchorElement(anchor), anchor.offsetTop);
            },

            isHistoryVirtualized: () => true,

            captureViewportAnchor: () => {
                const container = resolveScrollContainer();
                return container ? captureMessageViewportAnchor(container) : null;
            },

            restoreViewportAnchor: (anchor) => alignViewportAnchor(anchor) !== 'missing',

            alignViewportAnchor,

            unreadReplyStart: () => {
                const index = unreadReply ? rowIndexByKey.get(unreadReply.rowKey) : undefined;
                return unreadReply && index !== undefined ? { anchor: unreadReply, index } : null;
            },

            hasMessageRow: (messageId) => messageIndexMap.has(messageId),

            scrollToBottom: () => {
                const list = listRef.current;
                if (list) {
                    void list.scrollToEnd({ animated: false });
                    return;
                }
                const container = resolveScrollContainer();
                if (!container) return;
                container.scrollTop = container.scrollHeight + 4096;
            },

            getTimelineLayout: () => {
                const list = listRef.current;
                if (!list) return null;
                const { allEntries: entries, rows: currentRows } = committedTimelineRef.current;
                const state = list.getState();
                return {
                    entries,
                    rows: currentRows,
                    state: {
                        indexByKey: (key) => rowIndexByKey.get(key),
                        positionAtIndex: (index) => state.positionAtIndex(index) ?? Number.NaN,
                        sizeAtIndex: state.sizeAtIndex,
                        listen: (type, listener) => type === 'totalSize' && state.listen
                            ? state.listen(type, listener)
                            : () => {},
                    },
                };
            },
            subscribeTimelineLayout: (listener) => {
                timelineListeners.add(listener);
                return () => { timelineListeners.delete(listener); };
            },

            revealFoldedMessage,
        };

        if (typeof ref === 'function') {
            ref(handle);
            return () => {
                ref(null);
            };
        }

        const objectRef = ref;
        objectRef.current = handle;
        return () => {
            if (objectRef.current === handle) objectRef.current = null;
        };
    }, [alignViewportAnchor, cancelNavigationRef, findAnchorElement, findMessageElement, listRef, messageIndexMap, railNavigation, resolveScrollContainer, revealFoldedMessage, rowIndexByKey, scrollHistoryIndexIntoView, scrollMessageElementIntoView, settleNavigationTarget, timelineListeners, turnIndexMap, unreadReply, ref]);
};
