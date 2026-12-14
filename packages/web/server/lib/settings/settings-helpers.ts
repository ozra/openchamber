import { z } from 'zod';
import { createRequire } from 'node:module';

import { isOverviewFeatureAvailable } from '../overview/feature-flag.js';
import type { PermissionMode } from '../permission-auto-accept/modes.js';
import { asNonEmptyString } from '../shared/guards.js';
import { isBoolean, isString } from '../shared/object-guards.js';
import type { JsonValue } from '../shared/json-values.js';
import type { createSettingsNormalizationRuntime } from './settings-normalization-runtime.js';
import type { normalizeTunnelProvider, normalizeTunnelMode, normalizeOptionalPath } from '../tunnels/types.js';
import { idleStopSchema } from '../spaces/idle-stop.js';
import { sshHostSchema } from '../spaces/places/ssh-host.js';
import { sanitizeDictationSettings } from './settings-dictation.js';
import { keepOmittedBuiltinSections, sanitizeSidebarSections, type SidebarSection } from './settings-sidebar.js';
import { sanitizeSessionWorkSettings, sessionWorkResponseFields } from './settings-session-work.js';
import { keepOrderedSessionCostAmounts, sanitizeSessionLimitSettings } from './settings-session-limits.js';
import { hasSettingsFields, isNumber } from './settings-object-fields.js';
import { sanitizeWorkspaceFields } from './settings-workspace-fields.js';
import { sanitizeTunnelFields } from './settings-tunnel-fields.js';
import { sanitizeModelDefaults } from './settings-model-defaults.js';
import { sanitizeInterfaceFields } from './settings-interface-fields.js';
import type { customProviderIconsSchema, customProviderLogosSchema } from './settings-interface-fields.js';
import { sanitizeUsageFields } from './settings-usage-fields.js';

const settingsDocumentSchema = z.looseObject({});
export type SettingsDocument = z.infer<typeof settingsDocumentSchema>;
const isInteger = (value: unknown): value is number => Number.isInteger(value);
const isSetMember = (values: ReadonlySet<string>, value: unknown): value is string => isString(value) && values.has(value);
const hasIdleStopSetting = (value: unknown): value is z.infer<typeof idleStopSchema> => idleStopSchema.safeParse(value).success;
interface RegistryField {
  computed?: boolean;
  local?: boolean;
  owner?: string;
  secret?: boolean;
}
const settingsRegistry: { fields: Record<string, RegistryField> } = createRequire(import.meta.url)('./settings-registry.json');

type Normalization = ReturnType<typeof createSettingsNormalizationRuntime>;
export type SettingsHelpersDependencies = Pick<Normalization,
  'normalizePathForPersistence' | 'normalizeDirectoryPath' | 'normalizeTunnelBootstrapTtlMs'
  | 'normalizeTunnelSessionTtlMs' | 'normalizeManagedRemoteTunnelHostname'
  | 'normalizeManagedRemoteTunnelPresets' | 'normalizeManagedRemoteTunnelPresetTokens'
  | 'normalizeStringArray' | 'sanitizeModelRefs' | 'sanitizeSkillCatalogs' | 'sanitizeProjects'
> & {
  normalizeTunnelProvider: typeof normalizeTunnelProvider;
  normalizeTunnelMode: typeof normalizeTunnelMode;
  normalizeOptionalPath: typeof normalizeOptionalPath;
};

const isPersistableSettingsKey = (key: string) => {
  const field = settingsRegistry.fields[key];
  if (!field) return false;
  if (field.computed || field.local) return false;
  if (field.owner === 'desktop-shell') return false;
  return true;
};

const SECRET_SETTINGS_KEYS = Object.freeze(
  Object.entries(settingsRegistry.fields)
    .filter(([, field]) => field.secret === true)
    .map(([key]) => key),
);

import { DEFAULT_INPUT_HISTORY_LIMIT, DEFAULT_INPUT_HISTORY_SCOPE } from './input-history-scope.js';

const largeTextPasteBehaviorSchema = z.string().trim().pipe(z.enum(['ask', 'attach', 'inline', 'inline-double-paste']));
const documentAttachBehaviorSchema = z.string().trim().pipe(z.enum(['ask', 'save', 'convert']));
const fileEditorKeymapSchema = z.string().trim().pipe(z.enum(['default', 'vim']));

const AGENT_TOOL_BOOLEAN_KEYS = [
  'agentControlToolEnabled', 'agentScheduleToolEnabled', 'agentMemoryToolEnabled', 'agentMemoryDreamingEnabled',
  'agentKnowledgeToolEnabled', 'agentWorkflowToolEnabled', 'agentWorkflowAutoApprove', 'agentWorkflowAutoApproveLeads', 'agentNotifyToolEnabled',
  'agentRenderToolEnabled', 'agentImageToolEnabled', 'agentSecretToolEnabled', 'agentUsageToolEnabled', 'agentTerminalToolEnabled',
  'agentActionsToolEnabled',
] as const;

const dreamingModelSchema = z.string().trim().refine((value) => value === '' || /^[^/\s]+\/\S+$/.test(value));

type BooleanSettingsKey =
  | 'useSystemTheme' | 'workStatusPanelEnabled' | 'workStatusHiddenSectionsExplicit' | 'workStatusSectionOrderExplicit'
  | 'desktopLanAccessEnabled' | 'desktopKeepAwakeEnabled' | 'desktopMinimizeToTrayEnabled' | 'desktopMacMenuBarEnabled'
  | 'desktopLinuxNativeFrame' | 'messageSearchEnabled' | 'messageSearchReasoningEnabled'
  | 'sidebarKeepWorkInPlace' | 'sidebarKeepPinnedInPlace' | 'sidebarShowChatsSection' | 'sidebarShowWorkSection'
  | 'sidebarShowPinnedSection' | 'sidebarDetailedZoneRows' | 'sidebarShowSubagentSessions' | 'sidebarWorktreeNameByBranch'
  | 'sidebarShowArchiveButton' | 'sidebarKeepOpen' | 'arrowKeyPromptHistoryEnabled'
  | 'draftStartersVisible' | 'draftStartersCraftGoalAdded' | 'draftStartersScheduleTaskAdded'
  | 'showReasoningTraces' | 'streamingAutoFollowEnabled' | 'expandReasoningWhileStreaming'
  | 'codeBlockLineWrap' | 'tableCellWrap' | 'copyMessagesAsPlainText' | 'autoSaveEnabled' | 'fileEditorWrapLines'
  | 'confirmFileTreeMove' | 'layoutAnimations' | 'openLinksInBrowserPanel' | 'agentBrowserSharesLogins'
  | 'openTrackerLinksOnBoard' | 'diffWrapLines' | 'diffHideWhitespace' | 'allowPromptingSubagentSessions' | 'referencePreviewNewestFirst'
  | 'referencePreviewCollapseDescription'
  | 'savePastedImagesAsFiles' | 'keepModelOnAgentSwitch' | 'showOpenCodeRestartConfirm' | 'sessionTabsEnabled' | 'sessionTabsPerWorkspace'
  | 'terminalCloseOnExit' | 'terminalOpenOnProjectAction' | 'sessionRecapEnabled' | 'sessionSuggestionEnabled'
  | 'sessionWorkEnabled' | 'sessionWorkIncludesPinned' | 'sessionReviewOfferEnabled' | 'sessionGoalEnabled' | 'sessionGoalDefaultBudgetEnabled' | 'sessionCostAlertsEnabled'
  | 'collapsibleThinkingBlocks' | 'showTextJustificationActivity' | 'showDeletionDialog' | 'nativeNotificationsEnabled'
  | 'notifyOnSubtasks' | 'notifyOnCompletion' | 'notifyOnPullRequests' | 'notifyOnError' | 'notifyOnQuestion'
  | 'summarizeLastMessage' | 'autoDeleteEnabled' | 'sessionRetentionOnlyArchived' | 'sessionRetentionIncludeInWork'
  | 'mergedWorktreeCleanupEnabled' | 'worktreeArchiveOnDoneEnabled' | 'smallModelUseDefault' | 'autoCreateWorktree'
  | 'gitmojiEnabled' | 'defaultFileViewerPreview' | 'inputSpellcheckEnabled' | 'enterToSend' | 'enterToSendConfigured'
  | 'mobileReturnKeySends' | 'showOpenCodeUpdateNotifications' | 'useGlobalOpenCodeService' | 'agentWebToolEnabled' | 'isolatedSpacesEnabled'
  | 'showToolFileIcons' | 'showLiveActivityPreview' | 'showTurnChangedFiles' | 'showInstructionHistory' | 'keepEarlierReplies' | 'collapsibleUserMessages' | 'stickyUserHeader'
  | 'allowChatFileEditing' | 'allowPrivilegedChatFileEditing' | 'wideChatLayoutEnabled' | 'showSplitAssistantMessageActions' | 'directoryShowHidden'
  | 'filesViewShowGitignored' | 'reportUsage' | 'responseStyleEnabled' | 'dictationEnabled' | 'dictationAutoSend'
  | 'sttCorrectTranscript' | (typeof AGENT_TOOL_BOOLEAN_KEYS)[number];

type StringSettingsKey =
  | 'themeId' | 'locale' | 'lightThemeId' | 'darkThemeId' | 'splashBgLight' | 'splashFgLight' | 'splashBgDark'
  | 'splashFgDark' | 'lastDirectory' | 'homeDirectory' | 'opencodeBinary' | 'desktopUiPassword' | 'activeProjectId'
  | 'uiFont' | 'monoFont' | 'customUiFont' | 'customMonoFont' | 'uiFontWeight' | 'githubClientId' | 'githubScopes'
  | 'gitlabClientId' | 'fileEditorVimMappings' | 'tunnelProvider' | 'tunnelMode' | 'lastSelectedModel'
  | 'pwaAppName' | 'pwaOrientation' | 'mobileKeyboardMode' | 'browserProvider' | 'agentMemoryDreamingModel'
  | 'agentMemoryDreamingVariant' | 'agentImageModel' | 'isolatedSpacesSshHost' | 'openCodeUpdateToastDismissedVersion'
  | 'terminalShell' | 'openInAppId' | 'globalBehaviorPrompt' | 'responseStylePreset' | 'responseStyleCustomInstructions'
  | 'sttServerUrl' | 'sttModel' | 'sttEndpointPath' | 'sttKeyProvider' | 'sttLocalModel' | 'sttLanguage' | 'sttPrompt' | 'sidebarProjectDisplayMode'
  | 'sidebarViewMode' | 'sidebarListSessionGrouping' | 'sidebarGrouping' | 'sidebarProjectSortOrder'
  | 'selectionApprovalText';

type ClearableStringSettingsKey =
  | 'managedRemoteTunnelHostname' | 'managedRemoteTunnelSelectedPresetId' | 'defaultModel' | 'defaultVariant'
  | 'defaultAgent' | 'smallModelOverride' | 'smallModelVariant' | 'walkthroughModelOverride' | 'walkthroughModelVariant'
  | 'fallbackModel' | 'fallbackVariant' | 'defaultGitIdentityId' | 'zenModel' | 'chatsDefaultModel' | 'chatsDefaultVariant' | 'chatsDefaultAgent';

type NumberSettingsKey =
  | 'inputHistoryLimit' | 'sidebarSessionBatchSize' | 'liveBrowserTabLimit' | 'sessionGoalMaxAutoTurns'
  | 'sessionGoalDefaultBudget' | 'sessionCostWarnThreshold' | 'sessionCostCriticalThreshold' | 'sessionWorkAutoDoneDays' | 'summaryThreshold' | 'summaryLength' | 'maxLastMessageLength' | 'autoDeleteAfterDays'
  | 'tunnelSessionTtlMs' | 'tunnelHttpsPort' | 'fontSize' | 'chatFontSize' | 'terminalFontSize' | 'editorFontSize'
  | 'padding' | 'cornerRadius' | 'inputBarOffset';

type StringArraySettingsKey =
  | 'workStatusHiddenSections' | 'workStatusSectionOrder' | 'sidebarHiddenSections' | 'sidebarPageOrder' | 'sidebarHiddenPages' | 'securityScopedBookmarks'
  | 'pinnedDirectories' | 'providerOrder' | 'usageDropdownProviders' | 'accountSwitchProviders'
  | 'terminalLoginShells' | 'collapsedModelProviders' | 'recentAgents' | 'favoriteAgents';

export interface UsageModelGroups {
  customGroups?: { id: string; label: string; models: string[]; order: number }[];
  modelAssignments?: Record<string, string>;
  renamedGroups?: Record<string, string>;
}

interface AppNameFields {
  pwaAppName?: string;
}

interface DesktopSettingsFields {
  desktopLanAccessActive?: boolean;
  desktopLanAccessBlockedReason?: 'missing-password' | 'enterprise-mode' | null;
}

export type SanitizedSettings = Partial<Record<BooleanSettingsKey, boolean>>
  & Partial<Record<StringSettingsKey, string>>
  & Partial<Record<ClearableStringSettingsKey, string | undefined>>
  & Partial<Record<NumberSettingsKey, number>>
  & Partial<Record<StringArraySettingsKey, string[]>>
  & {
    themeVariant?: 'light' | 'dark';
    inputHistoryScope?: 'session' | 'global';
    desktopUpdateChannel?: 'stable' | 'canary';
    serverUpdateChannel?: 'stable' | 'canary';
    desktopWindowControlsPosition?: 'left' | 'right';
    desktopWindowControlsStyle?: 'classic' | 'traffic-lights';
    permissionAutoAccept?: { sessions: Record<string, PermissionMode | boolean>; revision: number };
    permissionDefaultMode?: PermissionMode;
    projects?: NonNullable<ReturnType<Normalization['sanitizeProjects']>>;
    sidebarSections?: SidebarSection[];
    sidebarPinLists?: { id: string; name: string }[];
    draftStarters?: { type: 'command' | 'skill'; name: string }[];
    fileTreeSide?: 'left' | 'right';
    largeTextPasteBehavior?: 'ask' | 'attach' | 'inline' | 'inline-double-paste';
    documentAttachBehavior?: 'ask' | 'save' | 'convert';
    fileEditorKeymap?: 'default' | 'vim';
    sessionGoalChecker?: 'classifier' | 'small-model';
    notificationMode?: 'always' | 'hidden-only';
    notificationTemplates?: object;
    usageDisplayMode?: 'usage' | 'remaining';
    sessionRetentionAction?: 'archive' | 'delete';
    tunnelBootstrapTtlMs?: number | null;
    managedLocalTunnelConfigPath?: string | null | undefined;
    managedRemoteTunnelToken?: string | null;
    managedRemoteTunnelPresets?: NonNullable<ReturnType<Normalization['normalizeManagedRemoteTunnelPresets']>>;
    managedRemoteTunnelPresetTokens?: NonNullable<ReturnType<Normalization['normalizeManagedRemoteTunnelPresetTokens']>>;
    followUpBehavior?: 'steer' | 'queue';
    isolatedSpacesIdleStop?: z.infer<typeof idleStopSchema>;
    timeFormatPreference?: 'auto' | '12h' | '24h';
    weekStartPreference?: 'auto' | 'sunday' | 'monday';
    chatRenderMode?: 'sorted' | 'live';
    messageStreamTransport?: 'auto' | 'ws' | 'sse';
    activityRenderMode?: 'collapsed' | 'grouped' | 'summary';
    mermaidRenderingMode?: 'svg' | 'ascii';
    userMessageRenderingMode?: 'markdown' | 'plain';
    chatWidth?: 'default' | 'wider' | 'full';
    conversationMapVisibility?: 'always' | 'whenRoom' | 'off';
    shortcutOverrides?: Record<string, string>;
    favoriteModels?: NonNullable<ReturnType<Normalization['sanitizeModelRefs']>>;
    recentModels?: NonNullable<ReturnType<Normalization['sanitizeModelRefs']>>;
    hiddenModels?: NonNullable<ReturnType<Normalization['sanitizeModelRefs']>>;
    customProviderIcons?: z.infer<typeof customProviderIconsSchema>;
    customProviderLogos?: z.infer<typeof customProviderLogosSchema>;
    recentEfforts?: Record<string, string[]>;
    lastUsedEfforts?: Record<string, string | null>;
    diffLayoutPreference?: 'dynamic' | 'inline' | 'side-by-side';
    gitChangesViewMode?: 'flat' | 'tree';
    toolJsonViewMode?: 'summary' | 'formatted' | 'raw';
    skillCatalogs?: NonNullable<ReturnType<Normalization['sanitizeSkillCatalogs']>>;
    usageSelectedModels?: Record<string, string[]>;
    usageCollapsedFamilies?: Record<string, string[]>;
    usageExpandedFamilies?: Record<string, string[]>;
    usageModelGroups?: Record<string, UsageModelGroups>;
    sttProvider?: 'local' | 'openai-compatible' | 'native-streaming';
  };

export const isMessageSearchEnabled = (settings: SettingsDocument | null | undefined) => settings?.messageSearchEnabled !== false;

export const createSettingsHelpers = (dependencies: SettingsHelpersDependencies) => {
  const {
    normalizePathForPersistence,
    normalizeDirectoryPath,
    normalizeTunnelBootstrapTtlMs,
    normalizeTunnelSessionTtlMs,
    normalizeTunnelProvider,
    normalizeTunnelMode,
    normalizeOptionalPath,
    normalizeManagedRemoteTunnelHostname,
    normalizeManagedRemoteTunnelPresets,
    normalizeManagedRemoteTunnelPresetTokens,
    normalizeStringArray,
    sanitizeModelRefs,
    sanitizeSkillCatalogs,
    sanitizeProjects,
  } = dependencies;

  const PWA_APP_NAME_MAX_LENGTH = 64;
  const VERSION_STRING_MAX_LENGTH = 128;
  const PWA_ORIENTATION_VALUES = new Set(['system', 'portrait', 'landscape']);
  const MOBILE_KEYBOARD_MODE_VALUES = new Set(['native', 'resize-content']);
  const UI_FONT_WEIGHT_VALUES = new Set(['regular', 'balanced', 'strong']);
  const normalizePwaAppName = (value: SettingsDocument[string], fallback = '') => {
    if (!isString(value)) {
      return fallback;
    }
    const normalized = value.trim().replace(/\s+/g, ' ');
    if (!normalized) {
      return fallback;
    }
    return normalized.slice(0, PWA_APP_NAME_MAX_LENGTH);
  };

  const normalizePwaOrientation = (value: SettingsDocument[string], fallback = 'system') => {
    if (!isString(value)) {
      return fallback;
    }
    const normalized = value.trim();
    if (PWA_ORIENTATION_VALUES.has(normalized)) {
      return normalized;
    }
    return fallback;
  };

  const normalizeMobileKeyboardMode = (value: SettingsDocument[string], fallback: string | null = 'native') => {
    if (!isString(value)) {
      return fallback;
    }
    const normalized = value.trim();
    if (MOBILE_KEYBOARD_MODE_VALUES.has(normalized)) {
      return normalized;
    }
    return fallback;
  };

  const normalizeFollowUpBehavior = (value: SettingsDocument[string], legacyQueueModeEnabled: boolean | null = null) => {
    if (value === 'immediate') {
      return 'steer';
    }
    if (value === 'steer' || value === 'queue') {
      return value;
    }
    if (legacyQueueModeEnabled === false) {
      return 'steer';
    }
    return 'queue';
  };

  const sanitizeSettingsUpdate = (payload: JsonValue | SettingsDocument | undefined): SanitizedSettings => {
    if (!hasSettingsFields(payload)) {
      return {};
    }

    const candidate = payload;
    const result: SanitizedSettings = {};

    sanitizeWorkspaceFields(candidate, result, { normalizePathForPersistence, normalizeDirectoryPath, normalizeStringArray, sanitizeProjects });

    if (isString(candidate.uiFont) && candidate.uiFont.length > 0) {
      result.uiFont = candidate.uiFont;
    }
    if (isString(candidate.monoFont) && candidate.monoFont.length > 0) {
      result.monoFont = candidate.monoFont;
    }
    if (isString(candidate.customUiFont)) {
      result.customUiFont = candidate.customUiFont.slice(0, 100);
    }
    if (isString(candidate.customMonoFont)) {
      result.customMonoFont = candidate.customMonoFont.slice(0, 100);
    }
    if (isSetMember(UI_FONT_WEIGHT_VALUES, candidate.uiFontWeight)) {
      result.uiFontWeight = candidate.uiFontWeight;
    }
    if (isString(candidate.githubClientId)) {
      const trimmed = candidate.githubClientId.trim();
      if (trimmed.length > 0) {
        result.githubClientId = trimmed;
      }
    }
    if (isString(candidate.githubScopes)) {
      const trimmed = candidate.githubScopes.trim();
      if (trimmed.length > 0) {
        result.githubScopes = trimmed;
      }
    }
    if (isString(candidate.gitlabClientId)) {
      const trimmed = candidate.gitlabClientId.trim();
      if (trimmed.length > 0) {
        result.gitlabClientId = trimmed;
      }
    }
    if (isBoolean(candidate.showReasoningTraces)) {
      result.showReasoningTraces = candidate.showReasoningTraces;
    }
    if (isBoolean(candidate.streamingAutoFollowEnabled)) {
      result.streamingAutoFollowEnabled = candidate.streamingAutoFollowEnabled;
    }
    if (isBoolean(candidate.expandReasoningWhileStreaming)) {
      result.expandReasoningWhileStreaming = candidate.expandReasoningWhileStreaming;
    }
    if (isBoolean(candidate.codeBlockLineWrap)) {
      result.codeBlockLineWrap = candidate.codeBlockLineWrap;
    }
    if (isBoolean(candidate.tableCellWrap)) {
      result.tableCellWrap = candidate.tableCellWrap;
    }
    const selectionApprovalText = z.string().transform((value) => value.slice(0, 1000)).safeParse(candidate.selectionApprovalText);
    if (selectionApprovalText.success) {
      result.selectionApprovalText = selectionApprovalText.data;
    }
    if (isBoolean(candidate.copyMessagesAsPlainText)) {
      result.copyMessagesAsPlainText = candidate.copyMessagesAsPlainText;
    }
    if (isBoolean(candidate.autoSaveEnabled)) {
      result.autoSaveEnabled = candidate.autoSaveEnabled;
    }
    if (candidate.fileEditorWrapLines === true || candidate.fileEditorWrapLines === false) {
      result.fileEditorWrapLines = candidate.fileEditorWrapLines;
    }
    if (candidate.confirmFileTreeMove === true || candidate.confirmFileTreeMove === false) {
      result.confirmFileTreeMove = candidate.confirmFileTreeMove;
    }
    if (candidate.layoutAnimations === true || candidate.layoutAnimations === false) {
      result.layoutAnimations = candidate.layoutAnimations;
    }
    if (candidate.openLinksInBrowserPanel === true || candidate.openLinksInBrowserPanel === false) {
      result.openLinksInBrowserPanel = candidate.openLinksInBrowserPanel;
    }
    if (candidate.agentBrowserSharesLogins === true || candidate.agentBrowserSharesLogins === false) {
      result.agentBrowserSharesLogins = candidate.agentBrowserSharesLogins;
    }
    if (isInteger(candidate.liveBrowserTabLimit) && candidate.liveBrowserTabLimit >= 1 && candidate.liveBrowserTabLimit <= 20) {
      result.liveBrowserTabLimit = candidate.liveBrowserTabLimit;
    }
    if (candidate.openTrackerLinksOnBoard === true || candidate.openTrackerLinksOnBoard === false) {
      result.openTrackerLinksOnBoard = candidate.openTrackerLinksOnBoard;
    }
    if (candidate.fileTreeSide === 'left' || candidate.fileTreeSide === 'right') {
      result.fileTreeSide = candidate.fileTreeSide;
    }
    if (isBoolean(candidate.allowPromptingSubagentSessions)) {
      result.allowPromptingSubagentSessions = candidate.allowPromptingSubagentSessions;
    }
    if (candidate.savePastedImagesAsFiles === true || candidate.savePastedImagesAsFiles === false) {
      result.savePastedImagesAsFiles = candidate.savePastedImagesAsFiles;
    }
    if (isBoolean(candidate.showOpenCodeRestartConfirm)) {
      result.showOpenCodeRestartConfirm = candidate.showOpenCodeRestartConfirm;
    }
    if (isBoolean(candidate.sessionTabsEnabled)) {
      result.sessionTabsEnabled = candidate.sessionTabsEnabled;
    }
    if (candidate.sessionTabsPerWorkspace === true || candidate.sessionTabsPerWorkspace === false) {
      result.sessionTabsPerWorkspace = candidate.sessionTabsPerWorkspace;
    }
    if (candidate.terminalCloseOnExit === true || candidate.terminalCloseOnExit === false) {
      result.terminalCloseOnExit = candidate.terminalCloseOnExit;
    }
    if (candidate.terminalOpenOnProjectAction === true || candidate.terminalOpenOnProjectAction === false) {
      result.terminalOpenOnProjectAction = candidate.terminalOpenOnProjectAction;
    }
    const largeTextPasteBehavior = largeTextPasteBehaviorSchema.safeParse(candidate.largeTextPasteBehavior);
    if (largeTextPasteBehavior.success) result.largeTextPasteBehavior = largeTextPasteBehavior.data;
    const documentAttachBehavior = documentAttachBehaviorSchema.safeParse(candidate.documentAttachBehavior);
    if (documentAttachBehavior.success) result.documentAttachBehavior = documentAttachBehavior.data;
    const fileEditorKeymap = fileEditorKeymapSchema.safeParse(candidate.fileEditorKeymap);
    if (fileEditorKeymap.success) result.fileEditorKeymap = fileEditorKeymap.data;
    if (isString(candidate.fileEditorVimMappings)) {
      result.fileEditorVimMappings = candidate.fileEditorVimMappings.slice(0, 10_000);
    }
    if (Array.isArray(candidate.providerOrder)) {
      result.providerOrder = normalizeStringArray(candidate.providerOrder);
    }
    if (isBoolean(candidate.sessionRecapEnabled)) {
      result.sessionRecapEnabled = candidate.sessionRecapEnabled;
    }
    if (isBoolean(candidate.sessionSuggestionEnabled)) {
      result.sessionSuggestionEnabled = candidate.sessionSuggestionEnabled;
    }
    Object.assign(result, sanitizeSessionWorkSettings(candidate));
    if (isBoolean(candidate.sessionReviewOfferEnabled)) {
      result.sessionReviewOfferEnabled = candidate.sessionReviewOfferEnabled;
    }
    sanitizeSessionLimitSettings(candidate, result);
    if (isBoolean(candidate.collapsibleThinkingBlocks)) {
      result.collapsibleThinkingBlocks = candidate.collapsibleThinkingBlocks;
    }
    if (isBoolean(candidate.showTextJustificationActivity)) {
      result.showTextJustificationActivity = candidate.showTextJustificationActivity;
    }
    if (isBoolean(candidate.showDeletionDialog)) {
      result.showDeletionDialog = candidate.showDeletionDialog;
    }
    if (isBoolean(candidate.nativeNotificationsEnabled)) {
      result.nativeNotificationsEnabled = candidate.nativeNotificationsEnabled;
    }
    if (isString(candidate.notificationMode)) {
      const mode = candidate.notificationMode.trim();
      if (mode === 'always' || mode === 'hidden-only') {
        result.notificationMode = mode;
      }
    }
    if (isBoolean(candidate.notifyOnSubtasks)) {
      result.notifyOnSubtasks = candidate.notifyOnSubtasks;
    }
    if (isBoolean(candidate.notifyOnCompletion)) {
      result.notifyOnCompletion = candidate.notifyOnCompletion;
    }
    if (candidate.notifyOnPullRequests === true || candidate.notifyOnPullRequests === false) {
      result.notifyOnPullRequests = candidate.notifyOnPullRequests;
    }
    if (isBoolean(candidate.notifyOnError)) {
      result.notifyOnError = candidate.notifyOnError;
    }
    if (isBoolean(candidate.notifyOnQuestion)) {
      result.notifyOnQuestion = candidate.notifyOnQuestion;
    }
    if (hasSettingsFields(candidate.notificationTemplates)) {
      result.notificationTemplates = candidate.notificationTemplates;
    }
    if (isBoolean(candidate.summarizeLastMessage)) {
      result.summarizeLastMessage = candidate.summarizeLastMessage;
    }
    if (isNumber(candidate.summaryThreshold) && Number.isFinite(candidate.summaryThreshold)) {
      result.summaryThreshold = Math.max(0, Math.round(candidate.summaryThreshold));
    }
    if (isNumber(candidate.summaryLength) && Number.isFinite(candidate.summaryLength)) {
      result.summaryLength = Math.max(10, Math.round(candidate.summaryLength));
    }
    if (isNumber(candidate.maxLastMessageLength) && Number.isFinite(candidate.maxLastMessageLength)) {
      result.maxLastMessageLength = Math.max(10, Math.round(candidate.maxLastMessageLength));
    }
    if (candidate.usageDisplayMode === 'usage' || candidate.usageDisplayMode === 'remaining') {
      result.usageDisplayMode = candidate.usageDisplayMode;
    }
    if (Array.isArray(candidate.usageDropdownProviders)) {
      result.usageDropdownProviders = normalizeStringArray(candidate.usageDropdownProviders);
    }
    if (isBoolean(candidate.autoDeleteEnabled)) {
      result.autoDeleteEnabled = candidate.autoDeleteEnabled;
    }
    if (isNumber(candidate.autoDeleteAfterDays) && Number.isFinite(candidate.autoDeleteAfterDays)) {
      const normalizedDays = Math.max(1, Math.min(365, Math.round(candidate.autoDeleteAfterDays)));
      result.autoDeleteAfterDays = normalizedDays;
    }
    if (candidate.sessionRetentionAction === 'archive' || candidate.sessionRetentionAction === 'delete') {
      result.sessionRetentionAction = candidate.sessionRetentionAction;
    }
    if (isBoolean(candidate.sessionRetentionOnlyArchived)) {
      result.sessionRetentionOnlyArchived = candidate.sessionRetentionOnlyArchived;
    }
    if (candidate.sessionRetentionIncludeInWork === true || candidate.sessionRetentionIncludeInWork === false) {
      result.sessionRetentionIncludeInWork = candidate.sessionRetentionIncludeInWork;
    }
    if (isBoolean(candidate.mergedWorktreeCleanupEnabled)) {
      result.mergedWorktreeCleanupEnabled = candidate.mergedWorktreeCleanupEnabled;
    }
    if (candidate.worktreeArchiveOnDoneEnabled === true || candidate.worktreeArchiveOnDoneEnabled === false) {
      result.worktreeArchiveOnDoneEnabled = candidate.worktreeArchiveOnDoneEnabled;
    }
    sanitizeTunnelFields(candidate, result, { normalizeTunnelBootstrapTtlMs, normalizeTunnelSessionTtlMs, normalizeTunnelProvider, normalizeTunnelMode, normalizeOptionalPath, normalizeManagedRemoteTunnelHostname, normalizeManagedRemoteTunnelPresets, normalizeManagedRemoteTunnelPresetTokens });
    sanitizeModelDefaults(candidate, result, { normalizeStringArray });
    if (isString(candidate.followUpBehavior)) {
      result.followUpBehavior = normalizeFollowUpBehavior(candidate.followUpBehavior);
    } else if (isBoolean(candidate.queueModeEnabled)) {
      result.followUpBehavior = normalizeFollowUpBehavior(undefined, candidate.queueModeEnabled);
    }
    if (isBoolean(candidate.autoCreateWorktree)) {
      result.autoCreateWorktree = candidate.autoCreateWorktree;
    }
    if (isBoolean(candidate.gitmojiEnabled)) {
      result.gitmojiEnabled = candidate.gitmojiEnabled;
    }
    if (isBoolean(candidate.defaultFileViewerPreview)) {
      result.defaultFileViewerPreview = candidate.defaultFileViewerPreview;
    }
    if (isString(candidate.zenModel)) {
      const trimmed = candidate.zenModel.trim();
      result.zenModel = trimmed.length > 0 ? trimmed : undefined;
    }
    if (isString(candidate.pwaAppName)) {
      result.pwaAppName = normalizePwaAppName(candidate.pwaAppName, undefined);
    }
    if (isString(candidate.pwaOrientation)) {
      result.pwaOrientation = normalizePwaOrientation(candidate.pwaOrientation, undefined);
    }
    if (isString(candidate.mobileKeyboardMode)) {
      const mode = normalizeMobileKeyboardMode(candidate.mobileKeyboardMode, null);
      if (mode) {
        result.mobileKeyboardMode = mode;
      }
    }
    if (isBoolean(candidate.inputSpellcheckEnabled)) {
      result.inputSpellcheckEnabled = candidate.inputSpellcheckEnabled;
    }
    if (isBoolean(candidate.arrowKeyPromptHistoryEnabled)) {
      result.arrowKeyPromptHistoryEnabled = candidate.arrowKeyPromptHistoryEnabled;
    }
    if (candidate.enterToSend === true || candidate.enterToSend === false) {
      result.enterToSend = candidate.enterToSend;
    }
    if (candidate.enterToSendConfigured === true || candidate.enterToSendConfigured === false) {
      result.enterToSendConfigured = candidate.enterToSendConfigured;
    }
    if (candidate.mobileReturnKeySends === true || candidate.mobileReturnKeySends === false) {
      result.mobileReturnKeySends = candidate.mobileReturnKeySends;
    }
    for (const key of ['showOpenCodeUpdateNotifications', 'keepModelOnAgentSwitch', 'useGlobalOpenCodeService', 'agentWebToolEnabled', 'diffWrapLines', 'diffHideWhitespace', 'referencePreviewNewestFirst', 'referencePreviewCollapseDescription', 'showLiveActivityPreview'] as const) {
      if (isBoolean(candidate[key])) result[key] = candidate[key];
    }
    if (isString(candidate.browserProvider) && candidate.browserProvider.trim()) {
      result.browserProvider = candidate.browserProvider.trim();
    }
    for (const key of AGENT_TOOL_BOOLEAN_KEYS) {
      if (isBoolean(candidate[key])) result[key] = candidate[key];
    }
    const dreamingModel = dreamingModelSchema.safeParse(candidate.agentMemoryDreamingModel);
    if (dreamingModel.success) result.agentMemoryDreamingModel = dreamingModel.data;
    const dreamingVariant = z.string().trim().safeParse(candidate.agentMemoryDreamingVariant);
    if (dreamingVariant.success) result.agentMemoryDreamingVariant = dreamingVariant.data;
    const agentImageModel = asNonEmptyString(candidate.agentImageModel);
    if (agentImageModel && /^[^/\s]+\/\S+$/.test(agentImageModel)) {
      result.agentImageModel = agentImageModel;
    }
    if (isBoolean(candidate.isolatedSpacesEnabled)) {
      result.isolatedSpacesEnabled = candidate.isolatedSpacesEnabled;
    }
    if (hasIdleStopSetting(candidate.isolatedSpacesIdleStop)) {
      result.isolatedSpacesIdleStop = { ...candidate.isolatedSpacesIdleStop };
    }
    const sshHost = sshHostSchema.safeParse(candidate.isolatedSpacesSshHost);
    if (sshHost.success) result.isolatedSpacesSshHost = sshHost.data;
    if (isString(candidate.openCodeUpdateToastDismissedVersion)) {
      const version = candidate.openCodeUpdateToastDismissedVersion.trim();
      result.openCodeUpdateToastDismissedVersion = version.slice(0, VERSION_STRING_MAX_LENGTH);
    }
    sanitizeInterfaceFields(candidate, result, { normalizeStringArray, sanitizeModelRefs, sanitizeSkillCatalogs });
    sanitizeUsageFields(candidate, result);

    if (isString(candidate.globalBehaviorPrompt)) {
      const value = candidate.globalBehaviorPrompt;
      if (value.length <= 1024 * 1024) {
        result.globalBehaviorPrompt = value;
      }
    }

    if (isBoolean(candidate.responseStyleEnabled)) {
      result.responseStyleEnabled = candidate.responseStyleEnabled;
    }

    if (
      isString(candidate.responseStylePreset) &&
      ['concise', 'detailed', 'mentor', 'pushback', 'noFiller', 'matchEnergy', 'warmPeer', 'custom'].includes(candidate.responseStylePreset)
    ) {
      result.responseStylePreset = candidate.responseStylePreset;
    }

    if (isString(candidate.responseStyleCustomInstructions)) {
      const value = candidate.responseStyleCustomInstructions;
      if (value.length <= 50_000) {
        result.responseStyleCustomInstructions = value;
      }
    }

    sanitizeDictationSettings(candidate, result);

    for (const key of Object.keys(result)) {
      if (!isPersistableSettingsKey(key)) {
        Reflect.deleteProperty(result, key);
      }
    }

    return result;
  };

  const mergePersistedSettings = (current: SettingsDocument, changes: SettingsDocument) => {
    const baseBookmarks = Array.isArray(changes.securityScopedBookmarks)
      ? changes.securityScopedBookmarks
      : Array.isArray(current.securityScopedBookmarks)
        ? current.securityScopedBookmarks
        : [];

    const next: SettingsDocument = {
      ...current,
      ...changes,
      securityScopedBookmarks: Array.from(
        new Set(
          baseBookmarks.filter((entry) => isString(entry) && entry.length > 0)
        )
      ),
    };

    if (Array.isArray(changes.sidebarSections) && Array.isArray(current.sidebarSections)) {
      next.sidebarSections = keepOmittedBuiltinSections(sanitizeSidebarSections(current.sidebarSections), changes.sidebarSections);
    }
    keepOrderedSessionCostAmounts(current, next);

    return next;
  };

  const formatSettingsResponse = (settings: SettingsDocument) => {
    const sanitized = sanitizeSettingsUpdate(settings);
    for (const key of SECRET_SETTINGS_KEYS) {
      Reflect.deleteProperty(sanitized, key);
    }
    const bookmarks = normalizeStringArray(settings.securityScopedBookmarks);
    const hasManagedRemoteTunnelToken = isString(settings?.managedRemoteTunnelToken) && settings.managedRemoteTunnelToken.trim().length > 0;
    const hasDesktopUiPassword = isString(settings?.desktopUiPassword) && settings.desktopUiPassword.trim().length > 0;
    const pwaAppName = normalizePwaAppName(settings?.pwaAppName, '');
    const pwaOrientation = normalizePwaOrientation(settings?.pwaOrientation, 'system');
    const mobileKeyboardMode = normalizeMobileKeyboardMode(settings?.mobileKeyboardMode, 'native');
    const inputHistoryScope = sanitized.inputHistoryScope ?? DEFAULT_INPUT_HISTORY_SCOPE;
    const inputHistoryLimit = sanitized.inputHistoryLimit ?? DEFAULT_INPUT_HISTORY_LIMIT;

    const appNameFields: AppNameFields = {};
    if (pwaAppName) appNameFields.pwaAppName = pwaAppName;
    const desktopFields: DesktopSettingsFields = {};
    if (process.env.OPENCHAMBER_RUNTIME === 'desktop') {
      desktopFields.desktopLanAccessActive = process.env.OPENCHAMBER_DESKTOP_LAN_ACCESS_ACTIVE === 'true';
      desktopFields.desktopLanAccessBlockedReason =
        process.env.OPENCHAMBER_DESKTOP_LAN_ACCESS_BLOCKED_REASON === 'missing-password'
          || process.env.OPENCHAMBER_DESKTOP_LAN_ACCESS_BLOCKED_REASON === 'enterprise-mode'
          ? process.env.OPENCHAMBER_DESKTOP_LAN_ACCESS_BLOCKED_REASON
          : null;
    }

    return {
      ...sanitized,
      hasManagedRemoteTunnelToken,
      hasDesktopUiPassword,
      agentMemoryFeatureAvailable: true,
      agentWorkflowFeatureAvailable: true,
      overviewFeatureAvailable: isOverviewFeatureAvailable(),
      routingFeatureAvailable: true,
      ...appNameFields,
      pwaOrientation,
      mobileKeyboardMode,
      inputHistoryScope,
      inputHistoryLimit,
      messageSearchEnabled: isMessageSearchEnabled(sanitized),
      ...sessionWorkResponseFields(sanitized),
      securityScopedBookmarks: bookmarks,
      pinnedDirectories: normalizeStringArray(settings.pinnedDirectories),
      ...desktopFields,
      showReasoningTraces:
        isBoolean(settings.showReasoningTraces)
          ? settings.showReasoningTraces
          : sanitized.showReasoningTraces ?? false,
      collapsibleThinkingBlocks:
        isBoolean(settings.collapsibleThinkingBlocks)
          ? settings.collapsibleThinkingBlocks
          : sanitized.collapsibleThinkingBlocks ?? true,
    };
  };

  return {
    normalizePwaAppName,
    normalizePwaOrientation,
    normalizeMobileKeyboardMode,
    sanitizeSettingsUpdate,
    mergePersistedSettings,
    formatSettingsResponse,
  };
};
