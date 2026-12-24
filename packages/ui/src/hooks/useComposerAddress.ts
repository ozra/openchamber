import * as React from 'react';

import { inlineCommentDraftSessionKey, resolveWorkDraftComposerKey } from '@/components/chat/composer/input/composerDraftIdentity';
import type { ChatDraftIdentity } from '@/lib/chatDraftPersistence';
import type { InlineCommentDraftTarget } from '@/stores/useInlineCommentDraftStore';
import { useInputStore, type ComposerAddress } from '@/sync/input-store';
import { useSessionUIStore, type SessionUIState } from '@/sync/session-ui-store';

const resolveInline = (
    published: InlineCommentDraftTarget | null,
    sessionKey: string | null,
    directory: string | null | undefined,
): InlineCommentDraftTarget | null => {
    if (published) return published;
    return directory && sessionKey ? { directory, sessionKey } : null;
};

const currentSessionKey = (state: SessionUIState): string | null => state.currentSessionId
    ?? (state.newSessionDraft?.open ? inlineCommentDraftSessionKey(resolveWorkDraftComposerKey(state.newSessionDraft)) : null);

export const readComposerDraftTarget = (directory: string | null | undefined): InlineCommentDraftTarget | null => resolveInline(
    useInputStore.getState().composerAddress?.inline ?? null,
    currentSessionKey(useSessionUIStore.getState()),
    directory,
);

export const readComposerAddress = (directory: string | null | undefined): ComposerAddress => {
    const address = useInputStore.getState().composerAddress;
    return {
        inline: resolveInline(address?.inline ?? null, currentSessionKey(useSessionUIStore.getState()), directory),
        attachments: address?.attachments ?? null,
    };
};

export const useComposerDraftTarget = (directory: string | null | undefined): InlineCommentDraftTarget | null => {
    const published = useInputStore((state) => state.composerAddress?.inline ?? null);
    const sessionKey = useSessionUIStore(currentSessionKey);
    return React.useMemo(
        () => resolveInline(published, sessionKey, directory),
        [directory, published, sessionKey],
    );
};

export const readComposerAttachmentTarget = (): ChatDraftIdentity | null =>
    useInputStore.getState().composerAddress?.attachments ?? null;
