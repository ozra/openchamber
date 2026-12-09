import { isPermissionMode, type PermissionMode } from '../permission-auto-accept/modes.js';
import { isBoolean, isString } from '../shared/object-guards.js';
import { sanitizeSidebarSettings } from './settings-sidebar.js';
import { isInputHistoryLimit, isInputHistoryScope } from './input-history-scope.js';
import type { SanitizedSettings, SettingsDocument, SettingsHelpersDependencies } from './settings-helpers.js';
import { hasSettingsFields } from './settings-object-fields.js';

const isFiniteNumber = (value: unknown): value is number => Number.isFinite(value);
const isSafeInteger = (value: unknown): value is number => Number.isSafeInteger(value);
const isSetMember = (values: ReadonlySet<string>, value: unknown): value is string => isString(value) && values.has(value);
const SIDEBAR_PROJECT_DISPLAY_MODE_VALUES = new Set(['all', 'single']);
const SIDEBAR_VIEW_MODE_VALUES = new Set(['projects', 'timeline']);
const SIDEBAR_LIST_SESSION_GROUPING_VALUES = new Set(['project', 'time']);
const UI_LOCALE_VALUES = new Set(['en', 'de', 'fr', 'nl', 'zh-CN', 'zh-TW', 'uk', 'es', 'pt-BR', 'ko', 'pl', 'ja', 'tr', 'ar', 'he']);
const SIDEBAR_PROJECT_SORT_ORDER_VALUES = new Set(['manual', 'a-z', 'z-a', 'date-added', 'recent']);

export function sanitizeWorkspaceFields(
  candidate: SettingsDocument,
  result: SanitizedSettings,
  { normalizePathForPersistence, normalizeDirectoryPath, normalizeStringArray, sanitizeProjects }: Pick<SettingsHelpersDependencies, 'normalizePathForPersistence' | 'normalizeDirectoryPath' | 'normalizeStringArray' | 'sanitizeProjects'>,
) {
  if (isString(candidate.themeId) && candidate.themeId.length > 0) {
    result.themeId = candidate.themeId;
  }
  if (candidate.themeVariant === 'light' || candidate.themeVariant === 'dark') {
    result.themeVariant = candidate.themeVariant;
  }
  if (isInputHistoryScope(candidate.inputHistoryScope)) {
    result.inputHistoryScope = candidate.inputHistoryScope;
  }
  if (isInputHistoryLimit(candidate.inputHistoryLimit)) {
    result.inputHistoryLimit = candidate.inputHistoryLimit;
  }
  if (isSetMember(UI_LOCALE_VALUES, candidate.locale)) {
    result.locale = candidate.locale;
  }
  if (isBoolean(candidate.useSystemTheme)) {
    result.useSystemTheme = candidate.useSystemTheme;
  }
  if (isString(candidate.lightThemeId) && candidate.lightThemeId.length > 0) {
    result.lightThemeId = candidate.lightThemeId;
  }
  if (isString(candidate.darkThemeId) && candidate.darkThemeId.length > 0) {
    result.darkThemeId = candidate.darkThemeId;
  }
  if (isString(candidate.splashBgLight) && candidate.splashBgLight.trim().length > 0) {
    result.splashBgLight = candidate.splashBgLight.trim();
  }
  if (isString(candidate.splashFgLight) && candidate.splashFgLight.trim().length > 0) {
    result.splashFgLight = candidate.splashFgLight.trim();
  }
  if (isString(candidate.splashBgDark) && candidate.splashBgDark.trim().length > 0) {
    result.splashBgDark = candidate.splashBgDark.trim();
  }
  if (isString(candidate.splashFgDark) && candidate.splashFgDark.trim().length > 0) {
    result.splashFgDark = candidate.splashFgDark.trim();
  }
  if (candidate.lastDirectory === '') {
    result.lastDirectory = '';
  } else if (isString(candidate.lastDirectory)) {
    const normalized = normalizePathForPersistence(candidate.lastDirectory);
    if (normalized.length > 0) {
      result.lastDirectory = normalized;
    }
  }
  if (isString(candidate.homeDirectory) && candidate.homeDirectory.length > 0) {
    const normalized = normalizePathForPersistence(candidate.homeDirectory);
    if (normalized.length > 0) {
      result.homeDirectory = normalized;
    }
  }

  if (isString(candidate.opencodeBinary)) {
    const normalized = normalizeDirectoryPath(candidate.opencodeBinary).trim();
    result.opencodeBinary = normalized;
  }
  if (isBoolean(candidate.workStatusPanelEnabled)) {
    result.workStatusPanelEnabled = candidate.workStatusPanelEnabled;
  }
  if (Array.isArray(candidate.workStatusHiddenSections)) {
    result.workStatusHiddenSections = [
      ...new Set(candidate.workStatusHiddenSections.filter((entry) => isString(entry) && entry.length > 0)),
    ];
  }
  for (const key of ['workStatusHiddenSectionsExplicit', 'workStatusSectionOrderExplicit'] as const) {
    if (isBoolean(candidate[key])) result[key] = candidate[key];
  }
  if (Array.isArray(candidate.workStatusSectionOrder)) {
    result.workStatusSectionOrder = [
      ...new Set(candidate.workStatusSectionOrder.filter((entry) => isString(entry) && entry.length > 0)),
    ];
  }
  if (isBoolean(candidate.desktopLanAccessEnabled)) {
    result.desktopLanAccessEnabled = candidate.desktopLanAccessEnabled;
  }
  if (isBoolean(candidate.desktopKeepAwakeEnabled)) {
    result.desktopKeepAwakeEnabled = candidate.desktopKeepAwakeEnabled;
  }
  if (isBoolean(candidate.desktopMinimizeToTrayEnabled)) {
    result.desktopMinimizeToTrayEnabled = candidate.desktopMinimizeToTrayEnabled;
  }
  if (candidate.desktopUpdateChannel === 'stable' || candidate.desktopUpdateChannel === 'canary') {
    result.desktopUpdateChannel = candidate.desktopUpdateChannel;
  }
  if (candidate.serverUpdateChannel === 'stable' || candidate.serverUpdateChannel === 'canary') {
    result.serverUpdateChannel = candidate.serverUpdateChannel;
  }
  if (isBoolean(candidate.desktopMacMenuBarEnabled)) {
    result.desktopMacMenuBarEnabled = candidate.desktopMacMenuBarEnabled;
  }
  if (isBoolean(candidate.desktopLinuxNativeFrame)) {
    result.desktopLinuxNativeFrame = candidate.desktopLinuxNativeFrame;
  }
  if (isString(candidate.desktopWindowControlsPosition)) {
    const mode = candidate.desktopWindowControlsPosition.trim();
    if (mode === 'auto' || mode === 'right') {
      result.desktopWindowControlsPosition = 'right';
    } else if (mode === 'left') {
      result.desktopWindowControlsPosition = 'left';
    }
  }
  if (isString(candidate.desktopWindowControlsStyle)) {
    const style = candidate.desktopWindowControlsStyle.trim();
    if (style === 'classic' || style === 'traffic-lights') {
      result.desktopWindowControlsStyle = style;
    }
  }
  if (hasSettingsFields(candidate.permissionAutoAccept) && !Array.isArray(candidate.permissionAutoAccept)) {
    const sessions: Record<string, boolean | PermissionMode> = {};
    const sourceSessions = candidate.permissionAutoAccept.sessions;
    if (hasSettingsFields(sourceSessions) && !Array.isArray(sourceSessions)) {
      for (const [sessionId, mode] of Object.entries(sourceSessions)) {
        if (sessionId && (isBoolean(mode) || isPermissionMode(mode))) sessions[sessionId] = mode;
      }
    }
    result.permissionAutoAccept = {
      sessions,
      revision: isSafeInteger(candidate.permissionAutoAccept.revision)
        && candidate.permissionAutoAccept.revision >= 0
        ? candidate.permissionAutoAccept.revision
        : 0,
    };
  }
  if (isPermissionMode(candidate.permissionDefaultMode)) {
    result.permissionDefaultMode = candidate.permissionDefaultMode;
  }
  if (isBoolean(candidate.messageSearchEnabled)) {
    result.messageSearchEnabled = candidate.messageSearchEnabled;
  }
  if (isBoolean(candidate.messageSearchReasoningEnabled)) {
    result.messageSearchReasoningEnabled = candidate.messageSearchReasoningEnabled;
  }
  if (isString(candidate.desktopUiPassword)) {
    result.desktopUiPassword = candidate.desktopUiPassword.trim();
  }
  if (Array.isArray(candidate.projects)) {
    const projects = sanitizeProjects(candidate.projects);
    if (projects) {
      result.projects = projects;
    }
  }
  if (isString(candidate.activeProjectId) && candidate.activeProjectId.length > 0) {
    result.activeProjectId = candidate.activeProjectId;
  }
  if (isSetMember(SIDEBAR_PROJECT_DISPLAY_MODE_VALUES, candidate.sidebarProjectDisplayMode)) {
    result.sidebarProjectDisplayMode = candidate.sidebarProjectDisplayMode;
  }
  if (isSetMember(SIDEBAR_VIEW_MODE_VALUES, candidate.sidebarViewMode)) {
    result.sidebarViewMode = candidate.sidebarViewMode;
  }
  if (isSetMember(SIDEBAR_LIST_SESSION_GROUPING_VALUES, candidate.sidebarListSessionGrouping)) {
    result.sidebarListSessionGrouping = candidate.sidebarListSessionGrouping;
  }
  if (isSetMember(SIDEBAR_LIST_SESSION_GROUPING_VALUES, candidate.sidebarGrouping)) {
    result.sidebarGrouping = candidate.sidebarGrouping;
  }
  if (isBoolean(candidate.sidebarKeepWorkInPlace)) {
    result.sidebarKeepWorkInPlace = candidate.sidebarKeepWorkInPlace;
  }
  if (isBoolean(candidate.sidebarKeepPinnedInPlace)) {
    result.sidebarKeepPinnedInPlace = candidate.sidebarKeepPinnedInPlace;
  }
  if (isFiniteNumber(candidate.sidebarSessionBatchSize)) {
    result.sidebarSessionBatchSize = Math.max(3, Math.min(50, Math.round(candidate.sidebarSessionBatchSize)));
  }
  if (isSetMember(SIDEBAR_PROJECT_SORT_ORDER_VALUES, candidate.sidebarProjectSortOrder)) {
    result.sidebarProjectSortOrder = candidate.sidebarProjectSortOrder;
  }
  if (isBoolean(candidate.sidebarShowChatsSection)) {
    result.sidebarShowChatsSection = candidate.sidebarShowChatsSection;
  }
  if (isBoolean(candidate.sidebarShowWorkSection)) {
    result.sidebarShowWorkSection = candidate.sidebarShowWorkSection;
  }
  if (isBoolean(candidate.sidebarShowPinnedSection)) result.sidebarShowPinnedSection = candidate.sidebarShowPinnedSection;
  if (isBoolean(candidate.sidebarDetailedZoneRows)) result.sidebarDetailedZoneRows = candidate.sidebarDetailedZoneRows;
  if (isBoolean(candidate.sidebarShowSubagentSessions)) result.sidebarShowSubagentSessions = candidate.sidebarShowSubagentSessions;
  if (candidate.sidebarWorktreeNameByBranch === true || candidate.sidebarWorktreeNameByBranch === false) {
    result.sidebarWorktreeNameByBranch = candidate.sidebarWorktreeNameByBranch;
  }
  if (isBoolean(candidate.sidebarShowArchiveButton)) result.sidebarShowArchiveButton = candidate.sidebarShowArchiveButton;
  if (isBoolean(candidate.sidebarKeepOpen)) result.sidebarKeepOpen = candidate.sidebarKeepOpen;
  sanitizeSidebarSettings(candidate, result);

  if (Array.isArray(candidate.securityScopedBookmarks)) {
    result.securityScopedBookmarks = normalizeStringArray(candidate.securityScopedBookmarks);
  }
  if (Array.isArray(candidate.pinnedDirectories)) {
    result.pinnedDirectories = normalizeStringArray(
      candidate.pinnedDirectories
        .map((entry) => (isString(entry) ? normalizePathForPersistence(entry) : entry))
        .filter((entry) => isString(entry) && entry.length > 0)
    );
  }
  if (Array.isArray(candidate.draftStarters)) {
    const seenStarters = new Set();
    const starters: { type: 'command' | 'skill'; name: string }[] = [];
    for (const entry of candidate.draftStarters) {
      if (!hasSettingsFields(entry)) continue;
      const type = entry.type === 'command' || entry.type === 'skill' ? entry.type : null;
      const name = isString(entry.name) ? entry.name.trim() : '';
      if (!type || !name) continue;
      const key = `${type}:${name}`;
      if (seenStarters.has(key)) continue;
      seenStarters.add(key);
      starters.push({ type, name });
    }
    result.draftStarters = starters;
  }
  if (isBoolean(candidate.draftStartersVisible)) {
    result.draftStartersVisible = candidate.draftStartersVisible;
  }
  if (isBoolean(candidate.draftStartersCraftGoalAdded)) {
    result.draftStartersCraftGoalAdded = candidate.draftStartersCraftGoalAdded;
  }
  if (isBoolean(candidate.draftStartersScheduleTaskAdded)) {
    result.draftStartersScheduleTaskAdded = candidate.draftStartersScheduleTaskAdded;
  }
}
