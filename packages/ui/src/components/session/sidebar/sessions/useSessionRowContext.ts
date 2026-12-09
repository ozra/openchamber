import React from 'react';
import type { SessionSidebarRenderContext } from '../sessionSidebarRowModel';
import type { SessionNode } from '../types';
import { formatProjectLabel, normalizePath } from '../utils';
import { useProjectsStore } from '@/stores/useProjectsStore';
import { formatDirectoryName } from '@/lib/utils';
import { resolveTooltipBranchLabel } from './sessionNodeItemUtils';
import type { SecondaryMeta } from './sessionNodeItemProps';
import { useSessionRowGuestMarks } from './useRowGuestMarks';
import { useSessionRefLines } from './useSessionRefLines';

type SessionRowContextInput = {
  node: SessionNode;
  projectId: string | null | undefined;
  secondaryMeta: SecondaryMeta | null | undefined;
  renderContext: SessionSidebarRenderContext;
  inWorkZone: boolean;
  archivedBucket: boolean;
  isVSCode: boolean;
  sessionDirectory: string | null;
  sessionProjectId: string | null | undefined;
  projectRootDirectory: string | null;
};

export function useSessionRowContext({
  node,
  projectId,
  secondaryMeta,
  renderContext,
  inWorkZone,
  archivedBucket,
  isVSCode,
  sessionDirectory,
  sessionProjectId,
  projectRootDirectory,
}: SessionRowContextInput) {
  const session = node.session;
  const displayProjectId = inWorkZone ? sessionProjectId : projectId;
  const projectLabelFromStore = useProjectsStore(
    React.useCallback((state) => {
      if ((!inWorkZone && secondaryMeta?.projectLabel) || !displayProjectId) return null;
      const project = state.projects.find((entry) => entry.id === displayProjectId);
      if (!project) return null;
      return project.label?.trim() || formatDirectoryName(normalizePath(project.path) ?? project.path, null) || project.path;
    }, [displayProjectId, inWorkZone, secondaryMeta?.projectLabel]),
  );
  const timelineProject = useProjectsStore(
    React.useCallback((state) => {
      if ((!inWorkZone && renderContext !== 'timeline-mixed') || !displayProjectId) return null;
      return state.projects.find((entry) => entry.id === displayProjectId) ?? null;
    }, [inWorkZone, renderContext, displayProjectId]),
  );
  const formattedStoreLabel = projectLabelFromStore ? formatProjectLabel(projectLabelFromStore) : null;
  const tooltipProjectLabel = inWorkZone ? formattedStoreLabel : secondaryMeta?.projectLabel ?? formattedStoreLabel;
  const tooltipBranchLabel = resolveTooltipBranchLabel(secondaryMeta, node.worktree?.branch ?? null);
  const branchInSpace = secondaryMeta?.inSpace === true;
  const { refLines, branchPrIconColor } = useSessionRefLines(session, node.worktree, isVSCode);
  const primaryRef = refLines[0] ?? null;
  const moreRefCount = Math.max(0, refLines.length - 1);
  const guestMarks = useSessionRowGuestMarks({
    shown: !isVSCode,
    sessionId: session.id,
    directory: sessionDirectory,
    projectId: sessionProjectId ?? null,
    projectRoot: projectRootDirectory,
    worktree: node.worktree,
    inProjectTree: renderContext === 'project' && !archivedBucket,
    metaBranch: branchInSpace ? null : secondaryMeta?.branchLabel ?? null,
  });
  return {
    timelineProject,
    tooltipProjectLabel,
    tooltipBranchLabel,
    branchInSpace,
    refLines,
    branchPrIconColor,
    primaryRef,
    moreRefCount,
    guestMarks,
  };
}
