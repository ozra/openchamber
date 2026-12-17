import React from 'react';
import type { TimelineListHandle } from '@/hooks/useChatTimelineScroll';

// The rail binds wheel and layout listeners on mount. The native list registers
// after its DOM refs settle, and a retained session can disconnect after a switch.
export function useSessionListRegistration(
    sessionKey: string,
    registerList: (list: TimelineListHandle | null, sessionKey: string) => void,
    scrollRef: React.RefObject<HTMLDivElement | null>,
) {
    const [registeredKey, setRegisteredKey] = React.useState<string | null>(null);
    const registerSessionList = React.useCallback((list: TimelineListHandle | null) => {
        registerList(list, sessionKey);
        if (!list) {
            setRegisteredKey((key) => key === sessionKey ? null : key);
        } else if (scrollRef.current && list.getScrollableNode() === scrollRef.current) {
            setRegisteredKey(sessionKey);
        }
    }, [registerList, scrollRef, sessionKey]);
    return { registerSessionList, railReady: registeredKey === sessionKey };
}
