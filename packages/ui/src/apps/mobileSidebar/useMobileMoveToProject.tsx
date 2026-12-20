import React from 'react';

import { MoveSessionDialog } from '@/components/session/MoveSessionDialog';
import { traitsOf } from '@/lib/locations/traits';
import type { Session } from '@/lib/opencode/model';
import { useIsSessionWorktreeMovePending } from '@/lib/worktrees/sessionWorktreeMove';
import { useSessionTurnActivity } from '@/sync/global-session-status';
import { getSessionDirectory } from '../mobileSessionFields';

export const useMobileMoveToProject = (session: Session, archived: boolean) => {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const moving = useIsSessionWorktreeMovePending(session.id);
  const activity = useSessionTurnActivity(session.id);
  const directory = getSessionDirectory(session);
  const canMove = !archived && !session.parentID && directory && !traitsOf(directory).isolated
    && !moving && activity === null;

  return {
    open: canMove ? () => setDialogOpen(true) : undefined,
    picker: dialogOpen ? (
      <MoveSessionDialog open onOpenChange={setDialogOpen} sessionId={session.id} sourceDirectory={directory} />
    ) : null,
  };
};
