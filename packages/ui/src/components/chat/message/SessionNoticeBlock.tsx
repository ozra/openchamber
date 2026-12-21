import React from 'react';

import { useOpenChatLink } from '@/components/chat/useOpenChatLink';
import { Icon } from '@/components/icon/Icon';
import type { IconName } from '@/components/icon/icons';
import { useEffectiveDirectory } from '@/hooks/useEffectiveDirectory';
import { useI18n } from '@/lib/i18n';
import { readDispatchedSessionResult } from '@/lib/opencode/dispatched-session';
import type { Message } from '@/lib/opencode/model';
import { ChatFileAction } from '@/components/chat/chatFileEditor/ChatFileActions';
import { ChatFileActionContext } from '@/components/chat/chatFileEditor/chatFileActionContext';
import { conversationColor, toolColor } from '@/lib/conversationColors';
import { noticeClass } from '@/lib/opencode/conversationClass';
import type { InstructionNotice, SessionNotice } from '@/lib/opencode/session-notices';
import { openSessionLink } from '@/lib/router/openSessionFromRoute';
import { useRepositoryUrlMatcher } from '@/lib/source-control/repositoryUrlMatcher';
import { cn } from '@/lib/utils';
import { readWorkflowReport } from '@/lib/workflows/report';
import { ReasoningTimelineBlock } from './parts/ReasoningPart';
import { SESSION_NOTICE_ROW_TEXT_CLASS as ROW_TEXT_CLASS, sessionNoticeLine } from './sessionNoticePresentation';
import { NAME_SLOT, readWake, WORKFLOW_REPORT_ICONS } from './wake';

const noticeColor = (notice: SessionNotice) => notice.kind === 'command-failed' ? toolColor('shell') : conversationColor(noticeClass(notice));

const PlainNoticeLine: React.FC<{ notice: SessionNotice; icon: IconName; iconClass?: string; title: string }> = ({ notice, icon, iconClass, title }) => (
    <div className="flex w-full min-w-0 items-center gap-1.5 py-1.5 sm:py-1 ps-px pe-2">
        <span className="flex-shrink-0" style={{ color: 'var(--tools-icon)' }}>
            <Icon name={icon} className={cn('h-3.5 w-3.5', iconClass)} />
        </span>
        <span className={cn(ROW_TEXT_CLASS, 'min-w-0', notice.kind === 'instruction' ? 'font-sans tabular-nums [overflow-wrap:anywhere]' : 'truncate')} style={{ color: noticeColor(notice) }} title={title} dir="auto">
            {title}
        </span>
    </div>
);

export const SessionReportBlock: React.FC<{ report: Message; blockId: string }> = ({ report, blockId }) => {
    const { t } = useI18n();
    const wake = readWake(report, t);
    const dispatched = readDispatchedSessionResult(report);
    const workflow = readWorkflowReport(report);
    if (!wake || (!dispatched && !workflow)) return null;
    const [before, after] = wake.title.split(NAME_SLOT);
    const sessionId = dispatched?.sessionID;
    return (
        <ReasoningTimelineBlock
            text={dispatched?.output ?? workflow?.output ?? ''}
            blockId={blockId}
            actions={sessionId ? (
                <button
                    type="button"
                    className="inline-flex h-6 items-center gap-1.5 whitespace-nowrap typography-meta text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:text-foreground"
                    onClick={() => void openSessionLink(sessionId, null)}
                >
                    <Icon name="external-link" className="size-3.5 shrink-0" />
                    {t('chat.dispatchedSession.open')}
                </button>
            ) : undefined}
            presentation={{
                labelColor: conversationColor(workflow ? 'automation.workflow' : 'delegation.result'),
                icon: workflow ? WORKFLOW_REPORT_ICONS[workflow.state] : wake.icon,
                iconClassName: wake.failed ? 'text-[var(--status-error)]' : undefined,
                title: after === undefined ? wake.title : <>{before}<bdi style={{ color: 'var(--tools-title)' }}>{wake.name}</bdi>{after}</>,
                expandLabel: t(dispatched ? 'chat.dispatchedSession.showAnswer' : 'chat.workflow.report.show'),
                collapseLabel: t(dispatched ? 'chat.dispatchedSession.hideAnswer' : 'chat.workflow.report.hide'),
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
                {notice.path && <div dir="auto" className="typography-meta font-sans break-all text-muted-foreground">{notice.path}</div>}
                {notice.note && <div className="typography-meta font-sans text-muted-foreground">{notice.note}</div>}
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
    const { t } = useI18n();
    const openChatLink = useOpenChatLink(useEffectiveDirectory() ?? '');
    const repositoryUrls = useRepositoryUrlMatcher();
    if (notice.kind === 'instruction' && !notice.infoOnly) return <InstructionRow notice={notice} blockId={blockId} />;
    const line = sessionNoticeLine(notice, t, repositoryUrls);
    if (line.mode === 'plain') return <PlainNoticeLine notice={notice} icon={line.icon} iconClass={line.iconClass} title={line.title} />;
    if (line.mode === 'link') {
        return (
            <a
                href={line.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group/notice flex w-full min-w-0 items-center gap-1.5 rounded-xl py-1.5 sm:py-1 ps-px pe-2 text-start focus-visible:outline-none"
                onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                    event.preventDefault();
                    openChatLink(line.url);
                }}
            >
                <span className="flex-shrink-0" style={{ color: 'var(--tools-icon)' }}>
                    <Icon name={line.icon} className={cn('h-3.5 w-3.5', line.iconClass)} />
                </span>
                <span
                    className={cn(ROW_TEXT_CLASS, 'flex-shrink-0 font-normal group-hover/notice:underline group-focus-visible/notice:underline')}
                    style={{ color: noticeColor(notice) }}
                >
                    {line.title}
                </span>
                <span className={cn(ROW_TEXT_CLASS, 'min-w-0 truncate')} style={{ color: 'var(--tools-description)' }} title={line.description}>
                    {line.description}
                </span>
            </a>
        );
    }
    return (
        <ReasoningTimelineBlock
            text={line.text}
            blockId={blockId}
            presentation={{
                labelColor: noticeColor(notice),
                icon: line.icon,
                iconClassName: line.iconClass,
                title: line.title,
                truncateTitle: line.group === 'page',
                expandLabel: t('chat.sessionNotice.showDetails'),
                collapseLabel: t('chat.sessionNotice.hideDetails'),
                markdownVariant: 'assistant',
                maxHeightClassName: 'max-h-[60vh]',
            }}
        />
    );
};
