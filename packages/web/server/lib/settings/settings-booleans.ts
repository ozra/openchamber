import { isBoolean } from '../shared/object-guards.js';
import type { SettingsDocument } from './settings-helpers.js';

const ACCEPTED_BOOLEAN_KEYS = [
  'pickProjectOnNewSession',
  'focusProjectSearchOnNewSession',
  'mobileSessionGrid', 'mobileSessionGridLabels',
  'mobileQuickNewVisible', 'mobileQuickDictationVisible',
  'agentControlToolEnabled', 'agentScheduleToolEnabled', 'agentMemoryToolEnabled', 'agentMemoryDreamingEnabled',
  'agentKnowledgeToolEnabled', 'agentWorkflowToolEnabled', 'agentWorkflowAutoApprove', 'agentWorkflowAutoApproveLeads', 'agentNotifyToolEnabled',
  'agentRenderToolEnabled', 'agentImageToolEnabled', 'agentSecretToolEnabled', 'agentUsageToolEnabled', 'agentTerminalToolEnabled',
  'agentActionsToolEnabled', 'leadsAutoCompact',
  'sidebarShowArchiveButton', 'sidebarKeepOpen', 'arrowKeyPromptHistoryEnabled',
  'showInstructionHistory', 'allowChatFileEditing', 'allowPrivilegedChatFileEditing',
] as const;

export type AcceptedBooleanKey = (typeof ACCEPTED_BOOLEAN_KEYS)[number];

export const applyBooleanSettings = (
  candidate: SettingsDocument,
  result: Partial<Record<AcceptedBooleanKey, boolean>>,
): void => {
  for (const key of ACCEPTED_BOOLEAN_KEYS) {
    if (isBoolean(candidate[key])) result[key] = candidate[key];
  }
};
