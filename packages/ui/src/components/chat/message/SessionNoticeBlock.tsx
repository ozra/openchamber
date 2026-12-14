
import React from 'react';

import { useOpenChatLink } from '@/components/chat/useOpenChatLink';
import { ChatFileAction } from '@/components/chat/chatFileEditor/ChatFileActions';
import { ChatFileActionContext } from '@/components/chat/chatFileEditor/chatFileActionContext';
import { Icon } from '@/components/icon/Icon';
import type { IconName } from '@/components/icon/icons';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { conversationColor, toolColor } from '@/lib/conversationColors';
import { useI18n, type I18nKey } from '@/lib/i18n';
import { noticeClass } from '@/lib/opencode/conversationClass';
import type { ExtensionWaitNotice, InstructionNotice, LeadNotice, PageAnswerNotice, PullRequestNotice, SessionNotice } from '@/lib/opencode/session-notices';
import { changeRequestCopy } from '@/lib/source-control/changeRequestCopy';
import { changeRequestTermOfUrl, useRepositoryUrlMatcher } from '@/lib/source-control/repositoryUrlMatcher';
import { cn } from '@/lib/utils';
import { ReasoningTimelineBlock } from './parts/ReasoningPart';

const folderName = (path: string): string => path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || path;

type FoldedSessionNotice = Exclude<SessionNotice, PullRequestNotice | ExtensionWaitNotice | PageAnswerNotice | LeadNotice | InstructionNotice>;

const useNoticeTitle = (notice: FoldedSessionNotice): string => {
    const { t } = useI18n();
    switch (notice.kind) {
        case 'plugin':
            return notice.label;
        case 'restart':
            return t('chat.sessionNotice.restart');
        case 'command-failed':
            return t('chat.sessionNotice.commandFailed', { command: notice.command });
        case 'moved':
            return notice.folder
                ? t('chat.sessionNotice.moved', { folder: folderName(notice.folder) })
                : t('chat.sessionNotice.movedUnknown');
    }
};

const PULL_REQUEST_EVENT_LABEL = {
    merged: 'chat.sessionNotice.pullRequest.merged',
    closed: 'chat.sessionNotice.pullRequest.closed',
    'checks-failed': 'chat.sessionNotice.pullRequest.checksFailed',
    'checks-passed': 'chat.sessionNotice.pullRequest.checksPassed',
    conflict: 'chat.sessionNotice.pullRequest.conflict',
    behind: 'chat.sessionNotice.pullRequest.behind',
    activity: 'chat.sessionNotice.pullRequest.activity',
    'queue-removed': 'chat.sessionNotice.pullRequest.queueRemoved',
} as const satisfies Record<PullRequestNotice['events'][number], I18nKey>;

const ROW_TEXT_CLASS = 'typography-meta !text-[length:var(--text-meta)] !leading-5 sm:!leading-6 tracking-normal';
const noticeColor = (notice: SessionNotice) => notice.kind === 'command-failed' ? toolColor('shell') : conversationColor(noticeClass(notice));

const PullRequestNoticeRow: React.FC<{ notice: PullRequestNotice }> = ({ notice }) => {
    const { t } = useI18n();
    const openChatLink = useOpenChatLink(useEffectiveDirectory() ?? '');
    const term = changeRequestTermOfUrl(notice.url, useRepositoryUrlMatcher());
    const failedChecks = notice.failedChecks.join(', ');
    const authors = notice.authors.join(', ');
    const changes = notice.events.map((event) => {
        if (event === 'checks-failed' && failedChecks) return t('chat.sessionNotice.pullRequest.checksFailedNames', { names: failedChecks });
        if (event === 'activity' && authors) return t('chat.sessionNotice.pullRequest.activityNames', { names: authors });
        if (event === 'queue-removed' && notice.queueRemovalReason) return t('chat.sessionNotice.pullRequest.queueRemovedWithReason', { reason: notice.queueRemovalReason });
        return t(PULL_REQUEST_EVENT_LABEL[event]);
    }).join(' · ');

    return (
        <a
            href={notice.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group/notice flex w-full min-w-0 items-center gap-1.5 rounded-xl py-1.5 sm:py-1 ps-px pe-2 text-start focus-visible:outline-none"
            onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                openChatLink(notice.url);
            }}
        >
            <span className="flex-shrink-0" style={{ color: 'var(--tools-icon)' }}>
                <Icon
                    name="git-pull-request"
                    className={cn('h-3.5 w-3.5', notice.events.includes('checks-failed') && 'text-[var(--status-error)]')}
                />
            </span>
            <span
                className={cn(ROW_TEXT_CLASS, 'flex-shrink-0 font-normal group-hover/notice:underline group-focus-visible/notice:underline')}
                style={{ color: noticeColor(notice) }}
            >
                {t(changeRequestCopy('chat.sessionNotice.pullRequest.title', term), { number: notice.number })}
            </span>
            <span className={cn(ROW_TEXT_CLASS, 'min-w-0 truncate')} style={{ color: 'var(--tools-description)' }} title={changes}>
                {changes}
            </span>
        </a>
    );
};

const PlainNoticeLine: React.FC<{ notice: SessionNotice; icon: IconName; title: string }> = ({ notice, icon, title }) => (
    <div className="flex w-full min-w-0 items-center gap-1.5 py-1.5 sm:py-1 ps-px pe-2">
        <span className="flex-shrink-0" style={{ color: 'var(--tools-icon)' }}>
            <Icon name={icon} className="h-3.5 w-3.5" />
        </span>
        <span className={cn(ROW_TEXT_CLASS, 'min-w-0 truncate')} style={{ color: noticeColor(notice) }} title={title} dir="auto">
            {title}
        </span>
    </div>
);

const ExtensionWaitNoticeRow: React.FC<{ notice: ExtensionWaitNotice; blockId: string }> = ({ notice, blockId }) => {
    const { t } = useI18n();
    if (notice.timerMinutes !== undefined && notice.outcome === 'fired') {
        return <PlainNoticeLine notice={notice} icon="timer" title={t('chat.waits.timerFired', { minutes: notice.timerMinutes })} />;
    }
    return (
        <ReasoningTimelineBlock
            text={notice.summary}
            blockId={blockId}
            presentation={{
                icon: 'timer',
                labelColor: noticeColor(notice),
                iconClassName: notice.outcome === 'ended' ? 'text-[var(--status-warning)]' : undefined,
                title: notice.scriptMinutes === undefined ? notice.subject : t('chat.waits.script', { minutes: notice.scriptMinutes }),
                expandLabel: t('chat.sessionNotice.showDetails'),
                collapseLabel: t('chat.sessionNotice.hideDetails'),
                markdownVariant: 'assistant',
                maxHeightClassName: 'max-h-[60vh]',
            }}
        />
    );
};

const PageAnswerNoticeRow: React.FC<{ notice: PageAnswerNotice; blockId: string }> = ({ notice, blockId }) => {
    const { t } = useI18n();
    const title = notice.outcome === 'answered'
        ? t('chat.sessionNotice.pageAnswer.answered', { title: notice.title, summary: notice.summary })
        : notice.outcome === 'declined'
            ? t('chat.sessionNotice.pageAnswer.declined', { title: notice.title })
            : t('chat.sessionNotice.pageAnswer.notDrawn', { title: notice.title });
    const failed = notice.outcome === 'ui-not-drawn';
    if (!notice.details) return <PlainNoticeLine notice={notice} icon="survey" title={title} />;
    return (
        <ReasoningTimelineBlock
            text={notice.details}
            blockId={blockId}
            presentation={{
                icon: failed ? 'error-warning' : 'survey',
                labelColor: noticeColor(notice),
                iconClassName: failed ? 'text-[var(--status-error)]' : undefined,
                title,
                expandLabel: t('chat.sessionNotice.showDetails'),
                collapseLabel: t('chat.sessionNotice.hideDetails'),
                markdownVariant: 'assistant',
                maxHeightClassName: 'max-h-[60vh]',
            }}
        />
    );
};

const LeadHandoverNoticeRow: React.FC<{ notice: Extract<LeadNotice, { kind: 'lead-handover' }> }> = ({ notice }) => {
    const { t } = useI18n();
    return <PlainNoticeLine notice={notice} icon="lead" title={t('chat.sessionNotice.leadHandover', { title: notice.title })} />;
};

const LeadReplyNoticeRow: React.FC<{ notice: Extract<LeadNotice, { kind: 'lead-answer' }>; blockId: string }> = ({ notice, blockId }) => {
    const { t } = useI18n();
    const [single] = notice.answers;
    if (single && notice.answers.length === 1 && notice.suggestions.length === 0) {
        return <PlainNoticeLine notice={notice} icon="survey" title={t('chat.sessionNotice.leadAnswer', { question: single.question, answer: single.answer })} />;
    }
    const details = [
        ...notice.answers.map(({ question, answer }) => `- ${question}\n  **${answer}**`),
        ...notice.suggestions.map(({ item, accepted }) => `- ${item}\n  **${t(accepted ? 'chat.leadDigest.accepted' : 'chat.leadDigest.declined')}**`),
    ].join('\n');
    return (
        <ReasoningTimelineBlock
            text={details}
            blockId={blockId}
            presentation={{
                icon: 'survey',
                labelColor: noticeColor(notice),
                title: t('chat.sessionNotice.leadReply'),
                expandLabel: t('chat.sessionNotice.showDetails'),
                collapseLabel: t('chat.sessionNotice.hideDetails'),
                markdownVariant: 'assistant',
                maxHeightClassName: 'max-h-[60vh]',
            }}
        />
    );
};

const FoldedNotice: React.FC<{ notice: FoldedSessionNotice; blockId: string }> = ({ notice, blockId }) => {
    const { t } = useI18n();
    const title = useNoticeTitle(notice);
    const failed = notice.kind === 'command-failed';
    return (
        <ReasoningTimelineBlock
            text={notice.text}
            blockId={blockId}
            presentation={{
                icon: failed ? 'error-warning' : 'information',
                labelColor: noticeColor(notice),
                iconClassName: failed ? 'text-[var(--status-error)]' : undefined,
                title,
                expandLabel: t('chat.sessionNotice.showDetails'),
                collapseLabel: t('chat.sessionNotice.hideDetails'),
                markdownVariant: 'assistant',
                maxHeightClassName: 'max-h-[60vh]',
            }}
        />
    );
};

const InstructionRow = ({ notice, blockId }: { notice: InstructionNotice; blockId: string }) => {
    const { t } = useI18n();
    const [expanded, setExpanded] = React.useState(false);
    const editable = React.useContext(ChatFileActionContext) && notice.path;
    const disclosure = (
        <details data-instruction-id={blockId} className="w-full min-w-0" onToggle={(event) => setExpanded(event.currentTarget.open)}>
            <summary className={cn(ROW_TEXT_CLASS, 'cursor-pointer py-1.5 sm:py-1 hover:underline', editable && 'pe-10')} style={{ color: noticeColor(notice) }}>
                <span className="inline-flex max-w-[90%] items-baseline gap-2 align-bottom">
                    <bdi className="truncate" title={notice.path ?? notice.label}>{notice.label}</bdi>
                    {notice.tokens !== undefined && <span className="shrink-0 tabular-nums">{t('chat.instructions.tokens', { count: notice.tokens })}</span>}
                </span>
            </summary>
            {expanded && <div className="min-w-0 pb-2">
                {notice.path && <div dir="auto" className="typography-code break-all text-muted-foreground">{notice.path}</div>}
                <pre dir="auto" className="typography-code leading-[var(--code-block-line-height)] max-h-[60vh] overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] select-text">{notice.text}</pre>
            </div>}
        </details>
    );
    if (!notice.path) return disclosure;
    return (
        <div className="relative w-full min-w-0">
            {disclosure}
            {editable && <div className="absolute inset-e-0 top-0 flex h-8 items-center">
                <ChatFileAction path={editable} />
            </div>}
        </div>
    );
};

export const SessionNoticeBlock: React.FC<{ notice: SessionNotice; blockId: string }> = ({ notice, blockId }) => {
    if (notice.kind === 'instruction') return <InstructionRow notice={notice} blockId={blockId} />;
    if (notice.kind === 'pull-request') return <PullRequestNoticeRow notice={notice} />;
    if (notice.kind === 'extension-wait') return <ExtensionWaitNoticeRow notice={notice} blockId={blockId} />;
    if (notice.kind === 'page-answer') return <PageAnswerNoticeRow notice={notice} blockId={blockId} />;
    if (notice.kind === 'lead-answer') return <LeadReplyNoticeRow notice={notice} blockId={blockId} />;
    if (notice.kind === 'lead-handover') return <LeadHandoverNoticeRow notice={notice} />;
    return <FoldedNotice notice={notice} blockId={blockId} />;
};
