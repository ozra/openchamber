import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { SessionActivityDuration } from '@/components/session/SessionActivityDuration';
import { SessionActivityIndicator } from '@/components/session/SessionActivityIndicator';
import { toggleSessionRead } from '@/components/session/sessionReadActions';
import { SessionTileMenu, type SessionShortcut, type SessionTap } from './SessionTileMenu';
import { useMobileMoveToProject } from './useMobileMoveToProject';
import { MenuAvailability } from '@/components/ui/menu-availability';
import { useFolderGoneLabel } from '@/components/session/sidebar/sessions/useFolderGoneLabel';
import { ContextMenuItem } from '@/components/ui/context-menu';
import { toast } from '@/components/ui';
import { GuestIcon } from '@/components/layout/GuestRailIcon';
import { useGuestActions } from '@/hooks/useGuestSurfaces';
import { guestSessionActions, type GuestActionEntry } from '@/lib/guests/actions';
import { runGuestSessionAction } from '@/lib/guests/session-action';
import { useSessionMessageRecordsForExport } from '@/sync/use-sync';
import { useSessionAiRenameAction } from '@/components/session/useSessionAiRenameAction';
import { isInWorkZoneRowKey, resolveTooltipBranchLabel, selectBlockingBadgeSessions } from '@/components/session/sidebar/sessions/sessionNodeItemUtils';
import { useShowsOpenHiddenSession } from '@/components/session/sidebar/sessions/useShowsOpenHiddenSession';
import { TimelineProjectName } from '@/components/session/sidebar/sessions/SessionTimelineRowBody';
import { useZoneProjectNames } from '@/components/session/sidebar/sessions/useZoneProjectNames';
import { useSessionRefLines } from '@/components/session/sidebar/sessions/useSessionRefLines';
import { useSessionRowGuestMarks } from '@/components/session/sidebar/sessions/useRowGuestMarks';
import { normalizePath } from '@/lib/pathNormalization';
import { MobileGuestMarks } from './MobileGuestMarks';
import { refTintStyle } from '@/lib/source-control/prVisualState';
import { isMultiLineTimelineContext, isPinnedZoneRowKey, sessionExpansionKey, type SessionSidebarRow } from '@/components/session/sidebar/sessionSidebarRowModel';
import { isChatDirectoryPath } from '@/lib/chatDirectories';
import { useMachineBranch } from '@/hooks/useMachineBranch';
import { useI18n } from '@/lib/i18n';
import { isSessionPinned } from '@/lib/sessionPins';
import { isDoneSuggested } from '@/lib/sessionWorkMetadata';
import { isOperatorChildSession } from '@/lib/sessionOperatorChild';
import { getLeadAvatar } from '@/lib/sessionLead';
import { LeadAvatarIcon } from '@/components/session/LeadAvatarIcon';
import { openLeadAppearance } from '@/components/session/leadAppearanceRequest';
import type { Session } from '@/lib/opencode/model';
import { handSessionToLead, setSessionLead } from '@/sync/session-lead';
import { useProjectLeads } from '@/components/session/sidebar/sessions/useProjectLeads';
import { takeOverSession } from '@/sync/session-take-over';
import { getSessionGoal } from '@/lib/sessionGoalMetadata';
import { collectSessionWorkInWork } from '@/components/session/sidebar/works/sidebarWorks';
import { cn } from '@/lib/utils';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { useGlobalSessionsStore } from '@/stores/useGlobalSessionsStore';
import { useSessionDisplayStore } from '@/stores/useSessionDisplayStore';
import { useSessionPinnedStore } from '@/stores/useSessionPinnedStore';
import { isChatCoveredByPage, useUIStore } from '@/stores/useUIStore';
import { useSessionTurnActivity } from '@/sync/global-session-status';
import { findBlockingRequestTarget, openBlockingRequestTarget } from '@/sync/sync-context';
import type { BlockingRequestKind } from '@/sync/session-request-hooks';
import { useHasSessionTurnDuration } from '@/sync/session-turn-duration';
import { useSessionUIStore } from '@/sync/session-ui-store';
import { canSessionBeUnread, useSessionMarkedUnread, useSessionUnread } from '@/sync/session-unread';
import { getSessionDirectory } from '../mobileSessionFields';
import { MobileProjectIcon } from '../MobileProjectIcon';
import { MobileSessionRenameForm } from '../MobileSessionRenameForm';
import { UnderMachineContext } from '@/components/session/sidebar/works/underMachine';
import { useMachineActionUnavailable } from '@/components/session/sidebar/works/useMachineActionUnavailable';
import { MobileSessionGoalGlyph, MobileSessionPendingBadgeButtons, MobileSessionPendingBadges } from '../MobileSessionStateBadges';
import { MobileSessionRowActions, MobileSwipeActionsRow, ROW_ACTION_SLOT_WIDTH, ROW_ACTIONS_WIDTH } from '../MobileSessionSwipe';
import { mobileSessionTitleClass } from '../mobileSessionTitle';
import { usePendingRequests } from '../usePendingRequests';
import { openMobileSession, renameMobileSession, runMobileSubtreeAction, selectMobileSession, toggleMobileSessionPin, toggleMobileSessionWork } from './mobileSessionActions';
import type { MobileTreeGeometry } from './mobileSidebarGeometry';
import { useMobileRowSwipe, useMobileSidebarActions, useMobileSidebarRowsStore } from './mobileSidebarState';
import { MobileRowMenu } from './MobileRowMenu';
import { copySessionId, copySessionLink } from '@/lib/sessionClipboard';
import { MOBILE_ACTIVE_ROW_CLASS, MobileRowChevron, MobileSlotChevron, MobileTwoLineLayout } from './mobileRowParts';
import { rowPlaceIcon } from '@/components/session/sidebar/sessions/rowPlace';

type SessionRowModel = Extract<SessionSidebarRow, { kind: 'session' }>;


function SessionListItems({ session, projectId, items, guests, runGuest, unavailable, hint }: {
  session: Session;
  projectId: string | null;
  items: SessionShortcut[];
  guests: GuestActionEntry[];
  runGuest: (entry: GuestActionEntry) => void;
  unavailable: string | null;
  hint?: string;
}) {
  const { t } = useI18n();
  const avatar = getLeadAvatar(session);
  const canLead = !session.parentID && !isOperatorChildSession(session);
  const leads = useProjectLeads(canLead && !avatar ? projectId : null, session.id);
  const appearance = canLead && avatar;
  return (
    <MenuAvailability reason={unavailable}>
      {items.map(({ icon, label, run }) => run ? (
        <ContextMenuItem key={icon} onClick={run}>
          <Icon name={icon} className="size-5 text-foreground" />
          {label}
        </ContextMenuItem>
      ) : null)}
      {hint && <div className="max-w-60 px-2 typography-meta text-muted-foreground">{hint}</div>}
      {appearance && (
        <ContextMenuItem onClick={() => openLeadAppearance(session, null)}>
          <LeadAvatarIcon sessionId={session.id} avatar={appearance} className="size-5" />
          {t('sessions.sidebar.session.menu.leadAppearance')}
        </ContextMenuItem>
      )}
      {leads.map((lead) => {
        const face = getLeadAvatar(lead);
        return (
          <ContextMenuItem key={lead.id} onClick={() => { void handSessionToLead(session.id, lead.id).catch(() => toast.error(t('sessions.sidebar.session.handToLead.failed'))); }}>
            {face && <LeadAvatarIcon sessionId={lead.id} avatar={face} className="size-5" />}
            <span className="min-w-0 break-words">{t('sessions.sidebar.session.menu.handToNamedLead', { title: lead.title || t('sessions.sidebar.session.untitled') })}</span>
          </ContextMenuItem>
        );
      })}
      {guests.map((entry) => (
        <ContextMenuItem key={`${entry.guest.id}:${entry.action.id}`} onClick={() => runGuest(entry)}>
          <GuestIcon icon={entry.icon} iconSrc={entry.iconSrc} className="size-5" />
          <span className="min-w-0 break-words">{entry.action.label}</span>
        </ContextMenuItem>
      ))}
    </MenuAvailability>
  );
}

export const MobileSessionRow: React.FC<{
  row: SessionRowModel;
  geometry: MobileTreeGeometry;
  toggleParent: (key: string) => void;
}> = ({ row, geometry, toggleParent }) => {
  const { t } = useI18n();
  const actions = useMobileSidebarActions();
  const { node, depth } = row;
  const session = node.session;
  const directory = getSessionDirectory(session);
  const unavailable = useMachineActionUnavailable(directory);
  const grid = useSessionDisplayStore((s) => s.mobileSessionGrid);
  const [tap, setTap] = React.useState<SessionTap | null>(null);
  const move = useMobileMoveToProject(session, row.archived);
  const { revealed, armed, renaming } = useMobileRowSwipe(row.key);
  const title = session.title?.trim() || t('mobile.sessions.untitled');
  const aiRename = useSessionAiRenameAction(session.id, session.directory, revealed || renaming);
  const isCurrent = useSessionUIStore((state) => state.currentSessionId === session.id);
  const chatCovered = useUIStore(isChatCoveredByPage);
  const active = isCurrent && !chatCovered;
  const isUnread = useSessionUnread(session.id);
  const markedUnread = useSessionMarkedUnread(session.id);
  const turnActivity = useSessionTurnActivity(session.id);
  const isStreaming = turnActivity !== null;
  const showUnread = !isStreaming && isUnread && (!active || markedUnread);
  const hasActivityDuration = useHasSessionTurnDuration(session.id, isStreaming);
  const showActivityDuration = (isStreaming || showUnread) && hasActivityDuration;
  const hasChildren = row.expanded !== undefined;
  const expanded = row.expanded === true;
  const showSubagentSessions = useSessionDisplayStore((state) => state.showSubagentSessions);
  const badgeDirectory = directory || normalizePath(row.groupDirectory);
  const pendingRequests = usePendingRequests(node, expanded, showSubagentSessions, badgeDirectory);
  const showsOpenHiddenSession = useShowsOpenHiddenSession(node, expanded, showSubagentSessions, chatCovered);
  const highlighted = active || showsOpenHiddenSession;
  const topLevel = !session.parentID;
  const sessionWorkEnabled = useUIStore((state) => state.sessionWorkEnabled);
  const sessionDoneHintEnabled = useUIStore((state) => state.sessionDoneHintEnabled);
  const pinned = useSessionPinnedStore((state) => isSessionPinned(state.ids, directory || null, session.id));
  const pinnedInWork = useSessionDisplayStore((state) => state.pinnedInWork);
  const ownsTrackableWork = sessionWorkEnabled && row.ownsWork && topLevel && !isChatDirectoryPath(directory);
  const pinBlocksWork = ownsTrackableWork && pinned && !pinnedInWork;
  const ownsWork = ownsTrackableWork && !pinBlocksWork;
  const sessionsInWork = React.useMemo(() => (ownsWork ? collectSessionWorkInWork(node) : []), [node, ownsWork]);
  const work = ownsWork
    ? { inWork: sessionsInWork.length > 0, onToggle: () => { void toggleMobileSessionWork(session, sessionsInWork, t); } }
    : undefined;
  const pin = topLevel && directory ? { pinned, onToggle: () => toggleMobileSessionPin(session, pinned, t) } : undefined;
  const inPinnedZone = isPinnedZoneRowKey(row.key);
  const inWorkZone = isInWorkZoneRowKey(row.key);
  const displayProjectId = inWorkZone ? row.ownerProjectId : row.projectId;
  const showDoneHint = sessionDoneHintEnabled && Boolean(work?.inWork) && !isStreaming && isDoneSuggested(session);
  const detailed = row.detailed === true || isMultiLineTimelineContext(row.renderContext);
  const project = useProjectsStore(React.useCallback(
    (state) => ((inWorkZone || (detailed && row.renderContext === 'timeline-mixed')) && displayProjectId ? state.projects.find((entry) => entry.id === displayProjectId) ?? null : null),
    [detailed, inWorkZone, displayProjectId, row.renderContext],
  ));
  const projectNamed = useZoneProjectNames();
  const place = row.secondaryMeta?.place ?? null;
  const machineName = place === 'machine' ? row.secondaryMeta?.machineName ?? null : null;
  const machineBranch = useMachineBranch(place === 'machine' ? normalizePath(session.directory ?? null) : null);
  const branch = place === 'machine'
    ? machineBranch ?? row.secondaryMeta?.branchLabel ?? null
    : resolveTooltipBranchLabel(row.secondaryMeta, node.worktree?.branch ?? null);
  const { refLines } = useSessionRefLines(session, node.worktree, false);
  const primaryRef = refLines[0] ?? null;
  const moreRefCount = Math.max(0, refLines.length - 1);
  const refMark = (withLabel: boolean) => (primaryRef ? (
    <span
      role="img"
      aria-label={refLines.map((line) => line.text).join(', ')}
      className="inline-flex shrink-0 items-center gap-0.5 typography-micro text-muted-foreground"
    >
      <Icon name={primaryRef.icon} className={cn('size-3', primaryRef.color && 'oc-ref-tint')} style={primaryRef.color ? refTintStyle(primaryRef.color) : undefined} />
      {withLabel ? <span className="leading-none tabular-nums">{primaryRef.label}</span> : null}
      {withLabel && moreRefCount > 0 ? <span className="leading-none tabular-nums text-muted-foreground">+{moreRefCount}</span> : null}
    </span>
  ) : null);
  const underMachine = React.useContext(UnderMachineContext);
  const machineMark = place === 'machine' && !underMachine
    ? <Icon name="server" className="size-3.5 shrink-0 text-muted-foreground" aria-hidden={false} role="img" aria-label={machineName ? t('sessions.sidebar.group.machineNamed', { machine: machineName }) : t('sessions.sidebar.group.machine')} />
    : null;
  const projectRoot = useProjectsStore(React.useCallback(
    (state) => (row.projectId ? state.projects.find((entry) => entry.id === row.projectId)?.path ?? null : null),
    [row.projectId],
  ));
  const guestMarks = useSessionRowGuestMarks({
    shown: true,
    sessionId: session.id,
    directory: normalizePath(session.directory ?? null),
    projectId: row.projectId ?? null,
    projectRoot,
    worktree: node.worktree,
    inProjectTree: row.renderContext === 'project' && !row.archived,
    metaBranch: place ? null : row.secondaryMeta?.branchLabel ?? null,
  });
  const marks = <MobileGuestMarks marks={guestMarks} onOpenRow={() => selectMobileSession(session, row.projectId, actions.close)} />;
  const toggle = hasChildren
    ? () => toggleParent(sessionExpansionKey(row.renderContext, row.archived, session.id))
    : undefined;

  const setRevealed = (next: boolean) => useMobileSidebarRowsStore.getState().setRevealed(row.key, next);
  const openSession = () => selectMobileSession(session, row.projectId, actions.close);
  const select = (event: React.MouseEvent) => {
    if (revealed) {
      setRevealed(false);
      return;
    }
    if (grid && event.detail > 0) {
      setTap({ id: session.id, x: event.clientX, y: event.clientY, time: event.timeStamp });
    } else {
      openSession();
    }
  };
  const stopRename = () => useMobileSidebarRowsStore.getState().stopRename();
  const guestActions = guestSessionActions(useGuestActions([directory, projectRoot]), isCurrent);
  const loadRecords = useSessionMessageRecordsForExport();
  const runGuestAction = (entry: GuestActionEntry) => {
    void runGuestSessionAction({
      entry,
      t,
      session: { id: session.id, title: session.title, directory },
      loadRecords: () => (directory
        ? loadRecords({ directory, sessionID: session.id }).catch(() => null)
        : Promise.resolve(null)),
      onLoadFailed: () => toast.error(t('sessions.sidebar.session.export.failedLoadHistory')),
    });
  };
  const waitingOnUser = pendingRequests.hasPermission || pendingRequests.hasForm;
  const openPendingRequest = (kind: BlockingRequestKind) => {
    if (revealed) {
      setRevealed(false);
      return;
    }
    const target = findBlockingRequestTarget(selectBlockingBadgeSessions(node, expanded, badgeDirectory, showSubagentSessions), kind);
    if (target) openBlockingRequestTarget(target, (sessionId, targetDirectory) => openMobileSession(sessionId, targetDirectory, row.projectId, actions.close));
  };
  const pendingBadgeButtons = waitingOnUser && !renaming
    ? <MobileSessionPendingBadgeButtons {...pendingRequests} onOpen={openPendingRequest} />
    : null;
  const liveOutcome = useGlobalSessionsStore(React.useCallback(
    (state) => state.entityById.get(session.id)?.outcome ?? session.outcome,
    [session.id, session.outcome],
  ));
  const isFailed = !aiRename.pending && !isStreaming && liveOutcome === 'failed';
  const liveState = aiRename.pending
    ? <Icon name="loader-4" className="size-3 shrink-0 animate-spin text-status-info" aria-label={t('sessions.aiRename.generating')} />
    : (isStreaming || isFailed || showUnread) && !waitingOnUser ? <SessionActivityIndicator state={turnActivity ?? (isFailed ? 'failed' : 'unread')} /> : null;
  const timeSlot = showActivityDuration && !waitingOnUser
    ? <SessionActivityDuration sessionId={session.id} running={isStreaming} className="shrink-0 typography-micro" />
    : null;
  const folderGoneLabel = useFolderGoneLabel(row.archived ? null : session.directory);
  const pinMarker = <>
    {pinned && !inPinnedZone ? <Icon name="pushpin" className="size-3 shrink-0 text-muted-foreground" aria-label={t('sessions.sidebar.session.status.pinned')} /> : null}
    {folderGoneLabel ? <Icon name="alert" className="size-3 shrink-0 text-status-warning" role="img" aria-hidden={false} aria-label={folderGoneLabel} /> : null}
  </>;
  const leadAvatar = getLeadAvatar(session);
  const leadMarker = leadAvatar
    ? <LeadAvatarIcon sessionId={session.id} avatar={leadAvatar} className="-me-1 size-3 shrink-0" role="img" aria-hidden={false} aria-label={t('sessions.sidebar.session.leadMark')} />
    : null;
  const doneHint = showDoneHint
    ? <Icon name="check" className="size-3.5 shrink-0 text-muted-foreground" aria-label={t('sessions.sidebar.session.work.doneSuggested')} />
    : null;
  const Title = inWorkZone ? 'button' : 'span';
  const titleText = (
    <Title {...(inWorkZone ? {
      type: 'button' as const,
      onClick: (event: React.MouseEvent) => { event.stopPropagation(); select(event); },
    } : {})} dir="auto" className={cn('block min-w-0 truncate oc-ui-start-align typography-ui-label', !(inWorkZone && toggle) && 'flex-1', inWorkZone && 'text-start [--oc-mobile-button-min-height:0px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', mobileSessionTitleClass({ active: highlighted, repeat: row.repeat, unread: showUnread, running: isStreaming, pending: pendingRequests }))}>
      {title}
    </Title>
  );
  const chevron = toggle ? <MobileRowChevron expanded={expanded} label={title} kind="session" onToggle={toggle} /> : null;
  const projectMark = project ? <MobileProjectIcon project={project} size="xs" /> : null;
  const titleMarks = <>
    {leadMarker}
    {inWorkZone ? projectMark : null}
    {titleText}
    {inWorkZone && chevron ? <span className="flex shrink-0">{chevron}</span> : null}
  </>;
  const renameForm = (indent: number, className?: string) => (
    <MobileSessionRenameForm
      initialTitle={title}
      indent={indent}
      aiRename={aiRename}
      className={className}
      onSubmit={(next) => {
        stopRename();
        void renameMobileSession(session.id, next, t);
      }}
      onCancel={stopRename}
    />
  );

  let content: React.ReactNode;
  if (detailed) {
    const lead = project ? <>
      {inWorkZone ? null : projectMark}
      {projectNamed ? <TimelineProjectName project={project} separated={false} /> : null}
    </> : null;
    const hasSecondLine = Boolean((project && (!inWorkZone || projectNamed)) || branch || machineMark || getSessionGoal(session) || primaryRef || waitingOnUser);
    content = (
      <MobileTwoLineLayout
        indent={geometry.detailedLeft(depth)}
        onSelect={renaming || inWorkZone ? undefined : select}
        chevron={inWorkZone ? null : chevron}
        firstLine={renaming
          ? renameForm(0, 'h-[1lh] pe-0 typography-ui-label [&_button]:size-6 [&_button>svg]:size-3.5')
          : <>
            {titleMarks}
            {inWorkZone && toggle ? <span className="ms-auto" /> : null}
            {doneHint}
            {hasSecondLine ? null : marks}
            {pinMarker}
            {liveState}
            {timeSlot}
          </>}
        secondLine={hasSecondLine ? <>
          {machineMark}
          {lead}
          {branch ? <>
            {place === 'space'
              ? <Icon name={rowPlaceIcon(place)} className="size-3.5 shrink-0" aria-hidden={false} role="img" aria-label={t('sessions.sidebar.group.space')} />
              : <Icon name="git-branch" className="size-3.5 shrink-0" />}
            <span className="block min-w-0 truncate typography-micro">{branch}</span>
          </> : null}
          <span className="ms-auto flex shrink-0 items-center gap-1.5">
            <MobileSessionGoalGlyph session={session} />
            {refMark(true)}
            {marks}
            {pendingBadgeButtons
              ? <span aria-hidden="true" className="invisible flex shrink-0 items-center gap-1.5"><MobileSessionPendingBadges {...pendingRequests} /></span>
              : <MobileSessionPendingBadges {...pendingRequests} />}
          </span>
        </> : null}
        secondLineEnd={pendingBadgeButtons}
      />
    );
  } else {
    const Row = inWorkZone ? 'div' : 'button';
    content = <>
      {chevron && !inWorkZone ? (
        <MobileSlotChevron slotLeft={geometry.slotLeft(depth)}>
          {chevron}
        </MobileSlotChevron>
      ) : null}
      {renaming ? renameForm(geometry.textLeft(depth)) : (
        <Row
          {...(inWorkZone ? {} : { type: 'button' as const, onClick: select })}
          className={cn('flex min-w-0 flex-1 items-center gap-2.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', inWorkZone ? 'min-h-[var(--oc-compact-session-row-height,2.25rem)]' : 'h-9', pendingBadgeButtons ? 'pe-2.5' : 'pe-3.5')}
          style={{ paddingInlineStart: inWorkZone ? geometry.detailedLeft(depth) : geometry.textLeft(depth), touchAction: 'manipulation' }}
        >
          {titleMarks}
          {inWorkZone && toggle ? <span className="ms-auto" /> : null}
          {doneHint}
          <MobileSessionGoalGlyph session={session} />
          {refMark(false)}
          {machineMark}
          {marks}
          {pendingBadgeButtons ? null : <MobileSessionPendingBadges {...pendingRequests} />}
          {pinMarker}
          {liveState}
          {timeSlot}
        </Row>
      )}
      {pendingBadgeButtons ? <span className="flex h-9 shrink-0 items-center gap-2.5 pe-3.5">{pendingBadgeButtons}</span> : null}
    </>;
  }

  const renderMenu = (point: SessionTap | null) => {
    const readIconName = isUnread ? 'mail-open' : 'mail';
    const read: SessionShortcut = {
      icon: readIconName,
      label: isUnread ? t('sessions.sidebar.session.menu.markRead') : t('sessions.sidebar.session.menu.markUnread'),
      caption: isUnread ? t('mobile.sessions.grid.read') : t('mobile.sessions.grid.unread'),
      run: canSessionBeUnread(session) ? () => toggleSessionRead(session.id, isUnread, t) : undefined,
    };
    const rename: SessionShortcut = { icon: 'edit', label: t('sessions.sidebar.session.menu.rename'), run: () => useMobileSidebarRowsStore.getState().startRename(row.key) };
    const track: SessionShortcut = {
      icon: work?.inWork ? 'check' : 'eye',
      label: work?.inWork ? t('sessions.sidebar.session.work.markDone') : t('sessions.sidebar.session.work.track'),
      caption: work?.inWork ? undefined : t('mobile.sessions.grid.track'),
      run: work?.onToggle,
    };
    const archive: SessionShortcut = { icon: 'archive', label: t('sessions.sidebar.bulkActions.archive'), run: () => { void runMobileSubtreeAction('archive', session, t); } };
    const pinItem: SessionShortcut = { icon: pin?.pinned ? 'unpin' : 'pushpin', label: pin?.pinned ? t('sessions.sidebar.session.menu.unpin') : t('sessions.sidebar.session.menu.pin'), run: pin?.onToggle };
    const lead: SessionShortcut = isOperatorChildSession(session) ? {
      icon: 'user', label: t('sessions.sidebar.session.menu.takeOver'),
      run: () => { void takeOverSession(session.id, directory || null).catch(() => toast.error(t('sessions.sidebar.session.takeOver.failed'))); },
    } : {
      icon: 'lead', label: leadAvatar ? t('sessions.sidebar.session.menu.stopLead') : t('sessions.sidebar.session.menu.makeLead'),
      run: topLevel ? () => { void setSessionLead(session.id, directory || null, !leadAvatar).catch(() => toast.error(t('sessions.sidebar.session.lead.failed'))); } : undefined,
    };
    const link: SessionShortcut = { icon: 'link', label: t('sessions.sidebar.session.menu.copySessionLink'), run: () => { void copySessionLink(session.id, t); } };
    const hint = pinBlocksWork ? t('sessions.sidebar.session.menuHint.trackPinnedTouch') : undefined;
    const list = <SessionListItems
      session={session}
      projectId={row.projectId ?? null}
      guests={guestActions}
      runGuest={runGuestAction}
      unavailable={unavailable}
      hint={point ? undefined : hint}
      items={point ? [pinItem, link, lead] : [read, rename, pinItem, track, lead, link, archive]}
    />;
    if (!point) return list;
    return (
      <SessionTileMenu
        tap={point}
        close={() => setTap(null)}
        open={openSession}
        remove={() => { void runMobileSubtreeAction('delete', session, t); }}
        title={title}
        unavailable={unavailable}
        hint={hint}
        shortcuts={[archive, rename, read, track,
          { icon: 'file-copy', label: t('sessions.sidebar.session.menu.copyId'), caption: t('mobile.sessions.grid.copy'), run: () => { void copySessionId(session.id, t); } },
          { icon: 'folder-received', label: t('mobile.sessions.grid.move'), run: move.open },
        ]}
      >{list}</SessionTileMenu>
    );
  };

  const swipeRow = (
    <MobileSwipeActionsRow
      actionsWidth={unavailable ? 0 : ROW_ACTIONS_WIDTH + (work ? ROW_ACTION_SLOT_WIDTH : 0) + (pin ? ROW_ACTION_SLOT_WIDTH : 0)}
      revealed={revealed}
      onRevealedChange={setRevealed}
      dataActiveSession={highlighted}
      sessionId={session.id}
      sessionActivity={waitingOnUser ? 'waiting' : isStreaming ? 'busy' : isFailed ? 'failed' : 'idle'}
      className={detailed ? undefined : 'oc-mobile-compact-session-row'}
      contentClassName={cn(
        'relative flex w-full items-center bg-background transition-colors',
        !detailed && 'oc-mobile-compact-session-content',
        highlighted && !row.repeat && MOBILE_ACTIVE_ROW_CLASS,
      )}
      actions={(
        <MobileSessionRowActions
          sessionId={session.id}
          title={title}
          revealed={revealed}
          confirmingDelete={armed}
          onArchive={() => { setRevealed(false); void runMobileSubtreeAction('archive', session, t); }}
          onRequestDelete={() => useMobileSidebarRowsStore.getState().arm(row.key)}
          onConfirmDelete={() => { setRevealed(false); void runMobileSubtreeAction('delete', session, t); }}
          onRequestRename={() => useMobileSidebarRowsStore.getState().startRename(row.key)}
          onRevealedChange={setRevealed}
          work={work}
          pin={pin}
        />
      )}
    >
      {inWorkZone && !renaming
        ? <div className="relative flex w-full min-w-0 items-center" onClick={select}>{content}</div>
        : content}
    </MobileSwipeActionsRow>
  );
  return grid ? <>
    {swipeRow}
    {tap?.id === session.id && renderMenu(tap)}
    {move.picker}
  </> : (
    <MobileRowMenu blockOutsideTap disabled={renaming || revealed} menu={renderMenu(null)}>
      {swipeRow}
    </MobileRowMenu>
  );
};
