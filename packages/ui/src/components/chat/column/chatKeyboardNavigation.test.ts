import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import { ownsChatPageKey } from './chatKeyboardNavigation';

test('ordinary focus pages the main chat, pinned focus stays local and editors keep paging', () => {
    const win = new Window();
    const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
    Object.defineProperty(globalThis, 'document', { value: win.document, configurable: true });
    try {
        document.body.innerHTML = `
            <button>Sidebar</button>
            <div data-chat-column="main"><div id="chat"></div><textarea></textarea></div>
            <div data-context-panel>
                <div data-chat-column="pinned"><div id="pin"></div><button id="local"></button></div>
                <button id="file"></button>
            </div>
            <div data-terminal-owner="main"><span></span></div>
            <div role="dialog"><button id="modal"></button></div>`;
        const main = document.getElementById('chat');
        const pin = document.getElementById('pin');
        if (!main || !pin) throw new Error('Missing chat viewport');
        for (const target of [document.body, document.querySelector('button'), main]) {
            expect(ownsChatPageKey(target, main)).toBe(true);
            expect(ownsChatPageKey(target, pin)).toBe(false);
        }
        expect(ownsChatPageKey(document.getElementById('local'), pin)).toBe(true);
        for (const target of document.querySelectorAll('#local, textarea, #file, span, #modal')) {
            expect(ownsChatPageKey(target, main)).toBe(false);
        }
    } finally {
        if (original) Object.defineProperty(globalThis, 'document', original);
        else Reflect.deleteProperty(globalThis, 'document');
        void win.happyDOM.close();
    }
});
