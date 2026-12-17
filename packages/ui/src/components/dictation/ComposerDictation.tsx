import React from 'react';

import { Icon } from '@/components/icon/Icon';
import { useI18n } from '@/lib/i18n';
import { useThemeSystem } from '@/contexts/useThemeSystem';
import { cn } from '@/lib/utils';
import { useDictation } from '@/hooks/useDictation';
import { useDictationModelDownloadProgress } from '@/hooks/useDictationModelDownloadProgress';
import { useComposerRecordingPublication } from '@/hooks/useComposerRecordingPublication';
import { ComposerPromptReadOnlyContext, ComposerUnderMessageSelectionContext } from '@/lib/dictation/composerRecording';
import { useWaitingBlink } from '@/hooks/useDurationTicker';
import { DictationWaveform } from '@/components/dictation/DictationWaveform';
import { isDictationCaptureSupported } from '@/lib/dictation/use-dictation-audio-source';
import { isVSCodeRuntime } from '@/lib/desktop';
import { useConfigStore } from '@/stores/useConfigStore';
import { useUIStore } from '@/stores/useUIStore';
import { formatShortcutForDisplay, getEffectiveShortcutCombo } from '@/lib/shortcuts';
import { withInlineInsertionBoundaries } from '@/components/chat/composer/text';
import { TooltipLabelWithShortcut } from '@/components/ui/action-toolbar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';

export interface DictationDraftContext {
    before: string;
    after: string;
}

let recordingOwner: HTMLSpanElement | null = null;

interface ComposerDictationProps {
    radius?: number | string;
    isMobile: boolean;
    footerIconButtonClass: string;
    footerPaddingClass: string;
    iconSizeClass: string;
    sendIconSizeClass: string;
    disabled?: boolean;
    onInsert: (text: string) => void;
    onInsertAndSend: (text: string) => void;
    onStart?: () => void;
    draftContext?: DictationDraftContext | null;
    onSendStart?: () => void;
    onActiveChange?: (active: boolean) => void;
    onContentHeightChange?: (height: number | null) => void;
    renderTrigger?: boolean;
    topAccessory?: React.ReactNode;
    scrollsWithPage?: boolean;
}

const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
};

export const ComposerDictation: React.FC<ComposerDictationProps> = ({
    radius,
    isMobile,
    footerIconButtonClass,
    footerPaddingClass,
    iconSizeClass,
    sendIconSizeClass,
    disabled,
    onInsert,
    onInsertAndSend,
    onStart,
    draftContext = null,
    onSendStart,
    onActiveChange,
    onContentHeightChange,
    renderTrigger = true,
    topAccessory,
    scrollsWithPage = false,
}) => {
    const { t } = useI18n();
    const { currentTheme } = useThemeSystem();
    const dictationEnabled = useConfigStore((state) => state.dictationEnabled);
    const dictationAutoSend = useConfigStore((state) => state.dictationAutoSend);
    const promptReadOnly = React.useContext(ComposerPromptReadOnlyContext);
    const selectingMessages = React.useContext(ComposerUnderMessageSelectionContext);
    const keyConfirmAction = dictationAutoSend && !promptReadOnly && !selectingMessages ? 'send' : 'insert';
    const shortcutOverrides = useUIStore((state) => state.shortcutOverrides);
    const dictationShortcut = formatShortcutForDisplay(getEffectiveShortcutCombo('toggle_dictation', shortcutOverrides), '');
    const [supported] = React.useState(() => !isVSCodeRuntime() && isDictationCaptureSupported());

    const pendingActionRef = React.useRef<'insert' | 'send' | null>(null);
    const composerMarkerRef = React.useRef<HTMLSpanElement | null>(null);
    const onInsertRef = React.useRef(onInsert);
    const onInsertAndSendRef = React.useRef(onInsertAndSend);
    React.useEffect(() => {
        onInsertRef.current = onInsert;
        onInsertAndSendRef.current = onInsertAndSend;
    }, [onInsert, onInsertAndSend]);

    const dictation = useDictation({
        onTranscript: (text) => {
            const action = pendingActionRef.current;
            pendingActionRef.current = null;
            if (action === 'send') {
                onInsertAndSendRef.current(text);
            } else {
                onInsertRef.current(text);
            }
        },
    });

    const {
        status,
        partialTranscript,
        subscribeLevel,
        duration,
        error,
        errorReason,
        startDictation,
        confirmDictation,
        cancelDictation,
        retryFailedDictation,
        acceptPartialTranscript,
        discardFailedDictation,
    } = dictation;
    const recordingBlink = useWaitingBlink(status === 'recording');

    const shown = supported && (dictationEnabled || status !== 'idle');
    const isModelDownloading = status === 'recording' && errorReason === 'model_download_in_progress';
    const downloadPercent = useDictationModelDownloadProgress(isModelDownloading);

    const statusRef = React.useRef(status);
    React.useLayoutEffect(() => {
        statusRef.current = status;
        if (status === 'idle' && recordingOwner === composerMarkerRef.current) {
            recordingOwner = null;
        }
    });

    const startRecording = React.useCallback(() => {
        if (!supported || !dictationEnabled || disabled || recordingOwner || statusRef.current !== 'idle') return;
        recordingOwner = composerMarkerRef.current;
        void startDictation();
    }, [supported, dictationEnabled, disabled, startDictation]);

    const onStartRef = React.useRef(onStart);
    React.useEffect(() => {
        onStartRef.current = onStart;
    }, [onStart]);
    const onSendStartRef = React.useRef(onSendStart);
    React.useEffect(() => {
        onSendStartRef.current = onSendStart;
    }, [onSendStart]);

    const confirmWith = React.useCallback((action: 'insert' | 'send') => {
        void confirmDictation(() => {
            pendingActionRef.current = action;
            if (action === 'send') {
                onSendStartRef.current?.();
            }
        });
    }, [confirmDictation]);

    const wasIdleRef = React.useRef(true);
    React.useLayoutEffect(() => {
        const idle = status === 'idle';
        if (wasIdleRef.current && !idle) {
            onStartRef.current?.();
        }
        wasIdleRef.current = idle;
    }, [status]);

    React.useLayoutEffect(() => {
        onActiveChange?.(status !== 'idle');
    }, [status, onActiveChange]);

    React.useEffect(() => {
        if (!shown) return;
        const marker = composerMarkerRef.current;
        const onToggle = (event: Event) => {
            const detail = (event as CustomEvent<{ composer?: HTMLFormElement; startOnly?: boolean }>).detail;
            const requestedForm = detail?.composer;
            if (requestedForm && (!marker || !requestedForm.contains(marker))) return;
            const targetForm = requestedForm
                ?? document.activeElement?.closest('form')
                ?? Array.from(document.querySelectorAll('[data-composer-dictation]'))
                    .find((element) => !element.closest('[data-chat-column="pinned"]'))?.closest('form');
            if (recordingOwner ? recordingOwner !== marker : !marker || !targetForm?.contains(marker)) return;
            event.stopImmediatePropagation();
            if (statusRef.current === 'idle') {
                startRecording();
            } else if (statusRef.current === 'recording' && !detail?.startOnly) {
                confirmWith(keyConfirmAction);
            }
        };
        window.addEventListener('openchamber:dictation-toggle', onToggle);
        return () => window.removeEventListener('openchamber:dictation-toggle', onToggle);
    }, [shown, startRecording, confirmWith, keyConfirmAction]);

    React.useEffect(() => {
        const marker = composerMarkerRef.current;
        return () => {
            if (recordingOwner === marker) recordingOwner = null;
        };
    }, [shown]);

    React.useEffect(() => {
        if ((status !== 'recording' && status !== 'starting') || selectingMessages) {
            return;
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.isComposing || !composerMarkerRef.current || recordingOwner !== composerMarkerRef.current) {
                return;
            }
            if (event.key === 'Enter' && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
                event.preventDefault();
                event.stopImmediatePropagation();
                if (status === 'recording') confirmWith(keyConfirmAction);
                return;
            }
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopImmediatePropagation();
                void cancelDictation();
            }
        };
        window.addEventListener('keydown', onKeyDown, { capture: true });
        return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
    }, [status, selectingMessages, confirmWith, cancelDictation, keyConfirmAction]);

    const overlayRef = React.useRef<HTMLDivElement | null>(null);
    const transcriptAreaRef = React.useRef<HTMLElement | null>(null);
    const transcriptContentRef = React.useRef<HTMLDivElement | null>(null);
    const actionsRef = React.useRef<HTMLDivElement | null>(null);
    const [footerHeight, setFooterHeight] = React.useState<number | null>(null);
    const isActiveStatus = status !== 'idle';
    const hasTranscript = isActiveStatus && (Boolean(partialTranscript.trim()) || draftContext !== null);
    const insertionMarkerRef = React.useRef<HTMLSpanElement | null>(null);

    const onContentHeightChangeRef = React.useRef(onContentHeightChange);
    React.useEffect(() => {
        onContentHeightChangeRef.current = onContentHeightChange;
    }, [onContentHeightChange]);
    const hasReportedHeightRef = React.useRef(false);
    const followTranscriptEndRef = React.useRef(true);
    React.useLayoutEffect(() => {
        if (!hasTranscript || scrollsWithPage) {
            if (hasReportedHeightRef.current) {
                hasReportedHeightRef.current = false;
                followTranscriptEndRef.current = true;
                onContentHeightChangeRef.current?.(null);
            }
            return;
        }
        const area = transcriptAreaRef.current;
        const content = transcriptContentRef.current;
        if (!area || !content) return;
        const firstReport = !hasReportedHeightRef.current;
        const insertionOffset = () => {
            const marker = insertionMarkerRef.current;
            if (!marker) return area.scrollHeight;
            return marker.getBoundingClientRect().bottom - area.getBoundingClientRect().top + area.scrollTop;
        };
        const scrollToInsertion = () => {
            area.scrollTop = Math.max(0, insertionOffset() + 24 - area.clientHeight);
        };
        const trackScroll = () => {
            followTranscriptEndRef.current = insertionOffset() - area.scrollTop - area.clientHeight <= 24;
        };
        area.addEventListener('scroll', trackScroll, { passive: true });
        const reportHeight = () => {
            const style = window.getComputedStyle(area);
            const padding = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
            hasReportedHeightRef.current = true;
            onContentHeightChangeRef.current?.(content.offsetHeight + padding);
            if (followTranscriptEndRef.current) {
                scrollToInsertion();
            }
        };
        reportHeight();
        const initialFollowFrame = firstReport ? window.requestAnimationFrame(() => {
            scrollToInsertion();
            followTranscriptEndRef.current = true;
        }) : null;
        const cleanupScroll = () => {
            area.removeEventListener('scroll', trackScroll);
            if (initialFollowFrame !== null) window.cancelAnimationFrame(initialFollowFrame);
        };
        if (!window.ResizeObserver) return cleanupScroll;
        const observer = new window.ResizeObserver(reportHeight);
        observer.observe(content);
        observer.observe(area);
        return () => {
            observer.disconnect();
            cleanupScroll();
        };
    }, [hasTranscript, partialTranscript, draftContext, scrollsWithPage]);

    React.useLayoutEffect(() => {
        if (!scrollsWithPage || !isActiveStatus) {
            return;
        }
        const content = transcriptContentRef.current;
        const actions = actionsRef.current;
        const page = content?.closest<HTMLElement>('.chat-scroll') ?? content?.closest('form');
        if (!content || !actions || !page) return;

        const deltaToReveal = () => {
            const rect = (insertionMarkerRef.current ?? content).getBoundingClientRect();
            const { top } = page.getBoundingClientRect();
            const bottom = actions.getBoundingClientRect().top;
            if (rect.bottom > bottom) return Math.ceil(rect.bottom - bottom + 8);
            return rect.bottom < top ? Math.floor(rect.bottom - top - 8) : 0;
        };
        const reveal = () => {
            if (followTranscriptEndRef.current) page.scrollTop += deltaToReveal();
        };
        const trackScroll = () => {
            followTranscriptEndRef.current = deltaToReveal() === 0;
        };

        const observer = new ResizeObserver(reveal);
        observer.observe(content);
        observer.observe(page);
        reveal();
        page.addEventListener('scroll', trackScroll, { passive: true });
        return () => {
            observer.disconnect();
            page.removeEventListener('scroll', trackScroll);
        };
    }, [draftContext, isActiveStatus, partialTranscript, scrollsWithPage]);

    React.useLayoutEffect(() => {
        if (!isActiveStatus) followTranscriptEndRef.current = true;
    }, [isActiveStatus]);
    useComposerRecordingPublication({ status, duration, error, errorReason, partialTranscript }, {
        finish: () => confirmWith('insert'),
        cancel: () => { void cancelDictation(); },
        retry: () => {
            pendingActionRef.current = 'insert';
            void retryFailedDictation();
        },
        discard: discardFailedDictation,
        acceptPartial: () => {
            pendingActionRef.current = 'insert';
            acceptPartialTranscript();
        },
        subscribeLevel,
    });

    React.useEffect(() => () => {
        if (hasReportedHeightRef.current) {
            hasReportedHeightRef.current = false;
            onContentHeightChangeRef.current?.(null);
        }
    }, []);
    React.useLayoutEffect(() => {
        if (!isActiveStatus) {
            return;
        }
        const realFooter = overlayRef.current?.closest<HTMLElement>('[data-chat-input-footer="true"]');
        if (realFooter && realFooter.offsetHeight > 0) {
            setFooterHeight(realFooter.offsetHeight);
        }
    }, [isActiveStatus]);

    if (!shown) {
        return null;
    }

    const isActive = status !== 'idle';

    const retry = () => {
        pendingActionRef.current = 'insert';
        void retryFailedDictation();
    };

    const placeholderText = (() => {
        if (status === 'starting') return t('chat.dictation.starting');
        if (status === 'failed') {
            return '';
        }
        if (status === 'uploading') {
            return t('chat.dictation.processing');
        }
        if (isModelDownloading) {
            return downloadPercent !== null
                ? t('chat.dictation.downloadingModelProgress', { percent: String(downloadPercent) })
                : t('chat.dictation.downloadingModel');
        }
        return t('chat.dictation.listening');
    })();

    const keepKeyboardFocusProps = {
        onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
        onPointerDownCapture: (event: React.PointerEvent) => {
            if (event.pointerType === 'touch') {
                event.preventDefault();
            }
        },
    } as const;

    const transcript = (
        <div ref={transcriptContentRef}>
            {draftContext ? (
                <p className="typography-markdown md:typography-ui-label whitespace-pre-wrap" style={{ color: currentTheme.colors.surface.mutedForeground }}>
                    {draftContext.before}
                    {partialTranscript ? (
                        <span style={{ color: currentTheme.colors.surface.foreground }}>
                            {withInlineInsertionBoundaries(partialTranscript.trim(), draftContext.before, draftContext.after)}
                        </span>
                    ) : placeholderText ? (
                        <span className="italic">
                            {withInlineInsertionBoundaries(placeholderText, draftContext.before, draftContext.after)}
                        </span>
                    ) : null}
                    <span
                        ref={insertionMarkerRef}
                        aria-hidden="true"
                        data-dictation-insertion="true"
                        className="mx-px inline-block h-[1.1em] w-0.5 rounded-full align-[-0.2em]"
                        style={{ backgroundColor: currentTheme.colors.primary.base }}
                    />
                    {draftContext.after}
                </p>
            ) : partialTranscript ? (
                <p className="typography-markdown md:typography-ui-label whitespace-pre-wrap" style={{ color: currentTheme.colors.surface.foreground }}>
                    {partialTranscript}
                </p>
            ) : (
                <p className="typography-markdown md:typography-ui-label" style={{ color: currentTheme.colors.surface.mutedForeground }}>
                    {placeholderText}
                </p>
            )}
            {status === 'failed' ? (
                <p className="typography-meta mt-1" style={{ color: currentTheme.colors.status.error }}>
                    {error || t('chat.dictation.failed')}
                </p>
            ) : null}
            {status === 'recording' && error && !isModelDownloading ? (
                <p className="typography-meta mt-1" style={{ color: currentTheme.colors.status.warning }}>
                    {error}
                </p>
            ) : null}
        </div>
    );

    return (
        <>
            <span ref={composerMarkerRef} data-composer-dictation hidden />
            {renderTrigger ? (
                <Tooltip>
                <TooltipTrigger asChild>
                <button
                    type="button"
                    {...keepKeyboardFocusProps}
                    className={footerIconButtonClass}
                    onClick={startRecording}
                    disabled={disabled || isActive}
                    aria-label={t('chat.dictation.start')}
                >
                    <Icon name="mic" className={cn(iconSizeClass, 'text-current')} />
                </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={8}><TooltipLabelWithShortcut label={t('chat.dictation.start')} shortcut={dictationShortcut} /></TooltipContent>
                </Tooltip>
            ) : null}
            {isActive ? (
                <div
                    ref={overlayRef}
                    className={cn(
                        'oc-dictation-overlay z-50 flex flex-col',
                        scrollsWithPage
                            ? 'relative oc-surface-floating oc-composer-surface oc-glass-floating oc-composer-sheen'
                            : 'absolute inset-0 overflow-x-hidden overflow-y-hidden',
                        isMobile && !scrollsWithPage && 'oc-composer-morph-content-fade oc-surface-elevated border border-edge shadow-[0_4px_16px_-4px_rgb(0_0_0_/_0.12)]',
                    )}
                    style={{ borderRadius: radius }}
                    data-dictation-page={scrollsWithPage ? '' : undefined}
                    role="dialog"
                    aria-label={t('chat.dictation.overlayAria')}
                >
                    {isMobile && !scrollsWithPage ? (
                        <div aria-hidden="true" data-dictation-glass="true" className="oc-surface-floating pointer-events-none absolute inset-0 -z-10" />
                    ) : null}
                    {topAccessory}
                    {scrollsWithPage ? <div className="px-3 pt-3.5 pb-2.5">{transcript}</div> : (
                        <ScrollableOverlay
                            ref={transcriptAreaRef}
                            outerClassName="flex-1 min-h-0"
                            className={cn('px-3', isMobile ? 'pt-3.5 pb-2.5' : 'pt-5 pb-2')}
                            disableHorizontal
                        >
                            {transcript}
                        </ScrollableOverlay>
                    )}
                    <div
                        ref={actionsRef}
                        className={cn('flex flex-shrink-0 items-center gap-x-3', scrollsWithPage
                            ? 'sticky bottom-0 min-h-11 bg-[var(--oc-composer-background)] px-1.5'
                            : footerPaddingClass)}
                        style={scrollsWithPage ? { borderEndStartRadius: radius, borderEndEndRadius: radius }
                            : footerHeight ? { height: footerHeight } : undefined}
                        data-dictation-actions=""
                    >
                        {status === 'recording' ? (
                            <>
                                <span className="relative ms-1 flex size-1.5 flex-shrink-0" aria-hidden="true">
                                    <span
                                        className={cn('relative inline-flex size-1.5 rounded-full', recordingBlink)}
                                        style={{ backgroundColor: currentTheme.colors.status.error }}
                                    />
                                </span>
                                <DictationWaveform subscribeLevel={subscribeLevel} className="block h-4 min-w-0 flex-1" />
                                <span className="typography-meta flex-shrink-0 tabular-nums" style={{ color: currentTheme.colors.surface.mutedForeground }}>
                                    {formatDuration(duration)}
                                </span>
                            </>
                        ) : status === 'uploading' ? (
                            <Icon name="loader-4" className="ms-1 h-4 w-4 animate-spin" style={{ color: currentTheme.colors.surface.mutedForeground }} />
                        ) : null}
                        <div className={cn('ms-auto flex flex-shrink-0 items-center', isMobile ? 'gap-x-1' : 'gap-x-1.5 md:gap-x-3')}>
                            {status === 'recording' ? (
                                <>
                                    <button
                                        type="button"
                                        {...keepKeyboardFocusProps}
                                        className={cn(footerIconButtonClass, 'text-muted-foreground hover:text-foreground')}
                                        onClick={() => {
                                            void cancelDictation();
                                        }}
                                        title={t('chat.dictation.cancel')}
                                        aria-label={t('chat.dictation.cancel')}
                                    >
                                        <Icon name="close" className={iconSizeClass} />
                                    </button>
                                    <button
                                        type="button"
                                        {...keepKeyboardFocusProps}
                                        className={footerIconButtonClass}
                                        onClick={() => confirmWith('insert')}
                                        title={t('chat.dictation.insert')}
                                        aria-label={t('chat.dictation.insert')}
                                    >
                                        <Icon name="check" className={iconSizeClass} />
                                    </button>
                                    <button
                                        type="button"
                                        {...keepKeyboardFocusProps}
                                        className={cn(footerIconButtonClass, 'text-primary hover:text-primary')}
                                        onClick={() => confirmWith('send')}
                                        title={t('chat.dictation.insertAndSend')}
                                        aria-label={t('chat.dictation.insertAndSend')}
                                    >
                                        <Icon name="send-plane-2" className={sendIconSizeClass} />
                                    </button>
                                </>
                            ) : status === 'uploading' || status === 'starting' ? (
                                <button
                                    type="button"
                                    {...keepKeyboardFocusProps}
                                    className={cn(footerIconButtonClass, 'text-muted-foreground hover:text-foreground')}
                                    onClick={() => {
                                        void cancelDictation();
                                    }}
                                    title={t('chat.dictation.cancel')}
                                    aria-label={t('chat.dictation.cancel')}
                                >
                                    <Icon name="close" className={iconSizeClass} />
                                </button>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        {...keepKeyboardFocusProps}
                                        className={cn(footerIconButtonClass, 'text-muted-foreground hover:text-foreground')}
                                        onClick={discardFailedDictation}
                                        title={t('chat.dictation.discard')}
                                        aria-label={t('chat.dictation.discard')}
                                    >
                                        <Icon name="close" className={iconSizeClass} />
                                    </button>
                                    <button
                                        type="button"
                                        {...keepKeyboardFocusProps}
                                        className={footerIconButtonClass}
                                        onClick={retry}
                                        title={t('chat.dictation.retry')}
                                        aria-label={t('chat.dictation.retry')}
                                    >
                                        <Icon name="refresh" className={iconSizeClass} />
                                    </button>
                                    {partialTranscript.trim() ? (
                                        <button
                                            type="button"
                                            {...keepKeyboardFocusProps}
                                            className={footerIconButtonClass}
                                            onClick={() => {
                                                pendingActionRef.current = 'insert';
                                                acceptPartialTranscript();
                                            }}
                                            title={t('chat.dictation.insert')}
                                            aria-label={t('chat.dictation.insert')}
                                        >
                                            <Icon name="check" className={iconSizeClass} />
                                        </button>
                                    ) : null}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            ) : null}
        </>
    );
};
