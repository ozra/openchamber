import type { useI18n } from '@/lib/i18n';
import type { useComposerSessionScope } from './useComposerSessionScope';
import type { useComposerEditorState } from './useComposerEditorState';
import type { useComposerDraftText } from './useComposerDraftText';
import type { useComposerDraftHistory } from './useComposerDraftHistory';
import type { useComposerDictationState } from './useComposerDictationState';
import type { ComposerSendHandlers } from './composerSendHandlers';
import React from 'react';
import { toast } from '@/components/ui';
import { appendInlineText, insertInlineTextAt, splitAtSelection } from '../text';
import { useDictationOrigin } from '../../composer/state/useDictationOrigin';
import { useOwnSlotHasComposerRecording } from '@/lib/dictation/composerRecording';

type Dependencies = {
    draftText: Pick<ReturnType<typeof useComposerDraftText>, 'setMessage' | 'composerText'>;
    i18n: Pick<ReturnType<typeof useI18n>, 't'>;
    dictationState: Pick<ReturnType<typeof useComposerDictationState>, 'dictationOriginRef' | 'dictationSendEndRef' | 'dictationSendInFlightRef'>;
    editorState: Pick<ReturnType<typeof useComposerEditorState>, 'composerRef' | 'cursorPosRef'>;
    draftHistory: Pick<ReturnType<typeof useComposerDraftHistory>, 'restoreDraft'>;
    sendHandlers: Pick<ComposerSendHandlers, 'handleSubmitRef'>;
    sessionScope: Pick<ReturnType<typeof useComposerSessionScope>, 'chatDraftIdentity' | 'currentSessionId' | 'isBtwActive' | 'newSessionDraft' | 'newSessionDraftOpen'>;
};

export function useComposerDictation({
    draftText, i18n, dictationState, editorState, draftHistory, sendHandlers, sessionScope,
}: Dependencies) {
    const { setMessage, composerText } = draftText;
    const { t } = i18n;
    const { dictationOriginRef, dictationSendEndRef, dictationSendInFlightRef } = dictationState;
    const { composerRef, cursorPosRef } = editorState;
    const { restoreDraft } = draftHistory;
    const { handleSubmitRef } = sendHandlers;
    const { chatDraftIdentity, currentSessionId, isBtwActive, newSessionDraft, newSessionDraftOpen } = sessionScope;

    const recordingActive = useOwnSlotHasComposerRecording();
    const { markDictationStart, markDictationSendConfirmed, keepTranscriptForOrigin, hasSendTargetMoved } = useDictationOrigin({
        originRef: dictationOriginRef,
        newSessionDraftId: newSessionDraftOpen && !currentSessionId && !isBtwActive ? newSessionDraft.draftId : null,
        identity: chatDraftIdentity,
        restoreDraft,
        onKeptForOrigin: () => {
            toast.info(t('chat.chatInput.toast.dictationKeptForOriginalSession'));
        },
    });

    const anchorRef = React.useRef<{ value: string; start: number; end: number } | null>(null);
    const [draftContext, setDraftContext] = React.useState<ReturnType<typeof splitAtSelection> | null>(null);
    const captureDictationStart = React.useCallback(() => {
        markDictationStart();
        const value = composerText.get();
        const editor = composerRef.current;
        const caret = cursorPosRef.current;
        const { start, end } = editor?.getValue() === value ? editor.getSelection() : { start: caret, end: caret };
        anchorRef.current = { value, start, end };
        setDraftContext(value ? splitAtSelection(value, start, end) : null);
    }, [markDictationStart, composerText, composerRef, cursorPosRef]);

    const spliceTranscript = React.useCallback((text: string) => {
        const anchor = anchorRef.current;
        anchorRef.current = null;
        setDraftContext(null);
        const value = composerText.get();
        if (anchor?.value === value) return insertInlineTextAt(value, anchor.start, anchor.end, text);
        const next = appendInlineText(value, text);
        return { text: next, caret: next.length };
    }, [composerText]);

    const keepForOtherDraft = React.useCallback((text: string) => {
        if (!keepTranscriptForOrigin(text)) return false;
        anchorRef.current = null;
        setDraftContext(null);
        return true;
    }, [keepTranscriptForOrigin]);

    const insertTranscript = React.useCallback((text: string) => {
        dictationSendEndRef.current?.();
        const next = spliceTranscript(text);
        setMessage(next.text);
        cursorPosRef.current = next.caret;
        setTimeout(() => {
            const editor = composerRef.current;
            if (editor?.getValue() !== next.text) return;
            editor.focus();
            editor.setSelection(next.caret);
        }, 0);
    }, [spliceTranscript, setMessage, dictationSendEndRef, composerRef, cursorPosRef]);

    const handleDictationInsert = React.useCallback((text: string) => {
        if (keepForOtherDraft(text)) return;
        insertTranscript(text);
    }, [insertTranscript, keepForOtherDraft]);

    const handleDictationInsertAndSend = React.useCallback((text: string) => {
        const targetMoved = hasSendTargetMoved();
        if (keepForOtherDraft(text)) return;
        if (targetMoved) {
            insertTranscript(text);
            return;
        }
        const next = spliceTranscript(text).text;
        setMessage(next);
        dictationSendInFlightRef.current = true;
        void handleSubmitRef.current({ presetText: next }).finally(() => {
            dictationSendEndRef.current?.();
        });
    }, [keepForOtherDraft, hasSendTargetMoved, insertTranscript, setMessage, spliceTranscript, handleSubmitRef, dictationSendEndRef, dictationSendInFlightRef]);

    return {
        handleDictationInsert, handleDictationInsertAndSend, markDictationStart: captureDictationStart,
        markDictationSendConfirmed, recordingActive, draftContext,
    };
}
