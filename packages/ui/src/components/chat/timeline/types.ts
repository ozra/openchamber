import type React from 'react';
import type { MessageViewportAnchor, ViewportAnchorAlignment } from '../lib/scroll/messageViewportAnchor';
import type { TimelineEntry } from '../lib/turns/timelineEntries';
import type { TimelineRow as TimelineRowRecord } from '../lib/turns/timelineRows';

export type RenderEntry = TimelineEntry;
export type RenderRow = TimelineRowRecord;
export type TurnEntry = Extract<RenderEntry, { kind: 'turn' }>;

export type ToggleTurnActivity = (key: string, options?: { open?: boolean; deep?: boolean }) => void;

export type RetryOverlay = {
    sessionId: string;
    lastIdleAt: number | null;
    notice?: {
        message: string;
        confirmedAt?: number;
        fallbackTimestamp?: number;
    };
};

export type ListMetrics = { readonly headerSize: number; readonly footerSize: number };

export type TimelineScrollContainerProps = {
    className?: string;
    style?: React.CSSProperties;
    tabIndex?: number;
    onClick?: React.MouseEventHandler<HTMLDivElement>;
    'data-scrollbar'?: string;
    'data-scroll-shadow'?: string;
    'data-orientation'?: string;
};

export interface MessageListHandle {
    scrollToTurnId: (turnId: string, options?: { behavior?: ScrollBehavior }) => boolean;
    scrollToMessageId: (messageId: string, options?: { behavior?: ScrollBehavior; rail?: { partId?: string } }) => boolean;
    captureViewportAnchor: () => MessageViewportAnchor | null;
    restoreViewportAnchor: (anchor: MessageViewportAnchor) => boolean;
    alignViewportAnchor: (anchor: MessageViewportAnchor) => ViewportAnchorAlignment;
    unreadReplyStart: () => { readonly anchor: Omit<MessageViewportAnchor, 'offsetTop'>; readonly index: number } | null;
    hasMessageRow: (messageId: string) => boolean;
    holdViewportAnchor: (anchor: { messageId: string; offsetTop: number }) => void;
    isHistoryVirtualized: () => boolean;
    scrollToBottom: () => void;
    getTimelineLayout?: () => MessageListTimelineLayout | null;
    subscribeTimelineLayout?: (listener: () => void) => () => void;
    revealFoldedMessage?: (messageId: string) => boolean;
}

export interface MessageListTimelineLayout {
    entries: readonly TimelineEntry[];
    rows: readonly RenderRow[];
    state: {
        indexByKey: (key: string) => number | undefined;
        positionAtIndex: (index: number) => number;
        sizeAtIndex: (index: number) => number | undefined;
        listen: (type: 'totalSize' | 'lastPositionUpdate', listener: () => void) => () => void;
    };
}
