import { z } from 'zod';

import { PROVIDER_LOGO_MIMES } from '../appearance/provider-logo-routes.js';
import { isBoolean, isString } from '../shared/object-guards.js';
import { sanitizeChatActivitySettings } from './settings-chat-activity.js';
import type { SanitizedSettings, SettingsDocument, SettingsHelpersDependencies } from './settings-helpers.js';
import { hasSettingsFields, isNumber } from './settings-object-fields.js';

const isFiniteNumber = (value: unknown): value is number => Number.isFinite(value);
const SHORTCUT_OVERRIDE_KEY_MAX_LENGTH = 128;
const SHORTCUT_OVERRIDE_VALUE_MAX_LENGTH = 128;
const TERMINAL_SHELL_VALUES = new Set(['auto', 'bash', 'zsh', 'sh', 'fish', 'pwsh', 'powershell', 'cmd', 'dash', 'ksh', 'nu']);
const conversationMapVisibilitySchema = z.enum(['always', 'whenRoom', 'off']);
const HIDDEN_MODELS_MAX = 1024;
const RECENT_EFFORTS_MAX_KEYS = 128;
const RECENT_EFFORTS_MAX_VARIANTS_PER_KEY = 5;
const LAST_USED_EFFORTS_MAX_KEYS = 512;
const lastUsedEffortsSchema = z.record(z.string(), z.string().trim().min(1).nullable().catch(undefined));

const sanitizeShortcutOverrides = (value: SettingsDocument[string]) => {
  if (!hasSettingsFields(value) || Array.isArray(value)) {
    return null;
  }
  const result: Record<string, string> = {};
  for (const [rawKey, rawValue] of Object.entries(value)) {
    const key = rawKey.trim();
    const combo = isString(rawValue) ? rawValue.trim() : '';
    if (!key || !combo) continue;
    result[key.slice(0, SHORTCUT_OVERRIDE_KEY_MAX_LENGTH)] = combo.slice(0, SHORTCUT_OVERRIDE_VALUE_MAX_LENGTH);
  }
  return result;
};

const sanitizeRecentEfforts = (value: SettingsDocument[string]) => {
  if (!hasSettingsFields(value) || Array.isArray(value)) {
    return null;
  }
  const result: Record<string, string[]> = {};
  const seenKeys = new Set();
  let count = 0;
  for (const [rawKey, rawVariants] of Object.entries(value)) {
    const key = rawKey.trim();
    if (!key || seenKeys.has(key)) continue;
    if (!Array.isArray(rawVariants)) continue;
    const variants = [];
    const seenVariants = new Set();
    for (const rawVariant of rawVariants) {
      const variant = isString(rawVariant) ? rawVariant.trim() : '';
      if (!variant || seenVariants.has(variant)) continue;
      seenVariants.add(variant);
      variants.push(variant);
      if (variants.length >= RECENT_EFFORTS_MAX_VARIANTS_PER_KEY) break;
    }
    if (variants.length === 0) continue;
    seenKeys.add(key);
    result[key] = variants;
    count += 1;
    if (count >= RECENT_EFFORTS_MAX_KEYS) break;
  }
  return count > 0 ? result : null;
};

const sanitizeLastUsedEfforts = (value: SettingsDocument[string]) => {
  const parsed = lastUsedEffortsSchema.safeParse(value);
  if (!parsed.success) return null;
  const result: Record<string, string | null> = {};
  const seenKeys = new Set();
  let count = 0;
  for (const [rawKey, effort] of Object.entries(parsed.data)) {
    const key = rawKey.trim();
    if (!key || seenKeys.has(key)) continue;
    if (effort === undefined) continue;
    seenKeys.add(key);
    result[key] = effort;
    count += 1;
    if (count >= LAST_USED_EFFORTS_MAX_KEYS) break;
  }
  return count > 0 ? result : null;
};


export const customProviderIconsSchema = z.record(
  z.string().trim().min(1).max(128),
  z.enum(['server', 'cloud', 'database', 'terminal', 'code', 'ai']),
);
const CUSTOM_PROVIDER_ICONS_MAX = 256;

const sanitizeCustomProviderIcons = (value: SettingsDocument[string]) => {
  const record = z.record(z.string(), z.unknown()).safeParse(value);
  if (!record.success) return undefined;
  const result: z.infer<typeof customProviderIconsSchema> = {};
  for (const [providerID, icon] of Object.entries(record.data).slice(0, CUSTOM_PROVIDER_ICONS_MAX)) {
    const entry = customProviderIconsSchema.safeParse({ [providerID]: icon });
    if (entry.success) Object.assign(result, entry.data);
  }
  return result;
};

export const customProviderLogosSchema = z.record(
  z.string().trim().min(1).max(128),
  z.object({
    mime: z.enum(PROVIDER_LOGO_MIMES),
    updatedAt: z.number().int().positive(),
  }),
);

const sanitizeCustomProviderLogos = (value: SettingsDocument[string]) => {
  const record = z.record(z.string(), z.unknown()).safeParse(value);
  if (!record.success) return undefined;
  const result: z.infer<typeof customProviderLogosSchema> = {};
  for (const [providerID, logo] of Object.entries(record.data).slice(0, CUSTOM_PROVIDER_ICONS_MAX)) {
    const entry = customProviderLogosSchema.safeParse({ [providerID]: logo });
    if (entry.success) Object.assign(result, entry.data);
  }
  return result;
};


export function sanitizeInterfaceFields(
  candidate: SettingsDocument,
  result: SanitizedSettings,
  { normalizeStringArray, sanitizeModelRefs, sanitizeSkillCatalogs }: Pick<SettingsHelpersDependencies, 'normalizeStringArray' | 'sanitizeModelRefs' | 'sanitizeSkillCatalogs'>,
) {
  if (isBoolean(candidate.showToolFileIcons)) {
    result.showToolFileIcons = candidate.showToolFileIcons;
  }
  if (isBoolean(candidate.showTurnChangedFiles)) {
    result.showTurnChangedFiles = candidate.showTurnChangedFiles;
  }
  if (isBoolean(candidate.allowChatFileEditing)) {
    result.allowChatFileEditing = candidate.allowChatFileEditing;
  }
  if (isBoolean(candidate.allowPrivilegedChatFileEditing)) {
    result.allowPrivilegedChatFileEditing = candidate.allowPrivilegedChatFileEditing;
  }
  if (isBoolean(candidate.showInstructionHistory)) {
    result.showInstructionHistory = candidate.showInstructionHistory;
  }
  if (isString(candidate.timeFormatPreference)) {
    const mode = candidate.timeFormatPreference.trim();
    if (mode === 'auto' || mode === '12h' || mode === '24h') {
      result.timeFormatPreference = mode;
    }
  }
  if (isString(candidate.weekStartPreference)) {
    const mode = candidate.weekStartPreference.trim();
    if (mode === 'auto' || mode === 'sunday' || mode === 'monday') {
      result.weekStartPreference = mode;
    }
  }
  if (isString(candidate.chatRenderMode)) {
    const mode = candidate.chatRenderMode.trim();
    if (mode === 'sorted' || mode === 'live') {
      result.chatRenderMode = mode;
    }
  }
  if (isString(candidate.messageStreamTransport)) {
    const mode = candidate.messageStreamTransport.trim();
    if (mode === 'auto' || mode === 'ws' || mode === 'sse') {
      result.messageStreamTransport = mode;
    }
  }
  sanitizeChatActivitySettings(candidate, result);
  if (isString(candidate.mermaidRenderingMode)) {
    const mode = candidate.mermaidRenderingMode.trim();
    if (mode === 'svg' || mode === 'ascii') {
      result.mermaidRenderingMode = mode;
    }
  }
  if (isString(candidate.userMessageRenderingMode)) {
    const mode = candidate.userMessageRenderingMode.trim();
    if (mode === 'markdown' || mode === 'plain') {
      result.userMessageRenderingMode = mode;
    }
  }
  if (isBoolean(candidate.collapsibleUserMessages)) {
    result.collapsibleUserMessages = candidate.collapsibleUserMessages;
  }
  if (candidate.stickyUserHeader === true || candidate.stickyUserHeader === false) {
    result.stickyUserHeader = candidate.stickyUserHeader;
  }
  if (candidate.chatWidth === 'default' || candidate.chatWidth === 'wider' || candidate.chatWidth === 'full') {
    result.chatWidth = candidate.chatWidth;
  }
  if (isBoolean(candidate.wideChatLayoutEnabled)) {
    result.wideChatLayoutEnabled = candidate.wideChatLayoutEnabled;
  }
  if (isBoolean(candidate.showSplitAssistantMessageActions)) {
    result.showSplitAssistantMessageActions = candidate.showSplitAssistantMessageActions;
  }
  if (isNumber(candidate.fontSize) && Number.isFinite(candidate.fontSize)) {
    result.fontSize = Math.max(50, Math.min(200, Math.round(candidate.fontSize)));
  }
  if (isFiniteNumber(candidate.chatFontSize)) {
    result.chatFontSize = Math.max(50, Math.min(200, Math.round(candidate.chatFontSize)));
  }
  if (isNumber(candidate.terminalFontSize) && Number.isFinite(candidate.terminalFontSize)) {
    result.terminalFontSize = Math.max(9, Math.min(52, Math.round(candidate.terminalFontSize)));
  }
  if (isNumber(candidate.editorFontSize) && Number.isFinite(candidate.editorFontSize)) {
    result.editorFontSize = Math.max(9, Math.min(32, Math.round(candidate.editorFontSize)));
  }
  if (isString(candidate.terminalShell)) {
    const shell = candidate.terminalShell.trim().toLowerCase();
    if (TERMINAL_SHELL_VALUES.has(shell)) result.terminalShell = shell;
  }
  if (Array.isArray(candidate.terminalLoginShells)) {
    result.terminalLoginShells = [...new Set(candidate.terminalLoginShells
      .filter(isString)
      .map((shell) => shell.trim().toLowerCase())
      .filter((shell) => TERMINAL_SHELL_VALUES.has(shell)))];
  }
  if (isNumber(candidate.padding) && Number.isFinite(candidate.padding)) {
    result.padding = Math.max(50, Math.min(200, Math.round(candidate.padding)));
  }
  if (isNumber(candidate.cornerRadius) && Number.isFinite(candidate.cornerRadius)) {
    result.cornerRadius = Math.max(0, Math.min(32, Math.round(candidate.cornerRadius)));
  }
  if (isNumber(candidate.inputBarOffset) && Number.isFinite(candidate.inputBarOffset)) {
    result.inputBarOffset = Math.max(0, Math.min(100, Math.round(candidate.inputBarOffset)));
  }

  const shortcutOverrides = sanitizeShortcutOverrides(candidate.shortcutOverrides);
  if (shortcutOverrides) {
    result.shortcutOverrides = shortcutOverrides;
  }

  const favoriteModels = sanitizeModelRefs(candidate.favoriteModels, 64);
  if (favoriteModels) {
    result.favoriteModels = favoriteModels;
  }

  const recentModels = sanitizeModelRefs(candidate.recentModels, 16);
  if (recentModels) {
    result.recentModels = recentModels;
  }

  const hiddenModels = sanitizeModelRefs(candidate.hiddenModels, HIDDEN_MODELS_MAX);
  if (hiddenModels) {
    result.hiddenModels = hiddenModels;
  }

  if (Array.isArray(candidate.collapsedModelProviders)) {
    result.collapsedModelProviders = normalizeStringArray(candidate.collapsedModelProviders);
  }

  const customProviderIcons = sanitizeCustomProviderIcons(candidate.customProviderIcons);
  if (customProviderIcons) {
    result.customProviderIcons = customProviderIcons;
  }

  const customProviderLogos = sanitizeCustomProviderLogos(candidate.customProviderLogos);
  if (customProviderLogos) {
    result.customProviderLogos = customProviderLogos;
  }

  if (Array.isArray(candidate.recentAgents)) {
    result.recentAgents = normalizeStringArray(candidate.recentAgents);
  }
  if (Array.isArray(candidate.favoriteAgents)) {
    result.favoriteAgents = normalizeStringArray(candidate.favoriteAgents);
  }

  const recentEfforts = sanitizeRecentEfforts(candidate.recentEfforts);
  if (recentEfforts) {
    result.recentEfforts = recentEfforts;
  }

  const lastUsedEfforts = sanitizeLastUsedEfforts(candidate.lastUsedEfforts);
  if (lastUsedEfforts) {
    result.lastUsedEfforts = lastUsedEfforts;
  }
  if (isString(candidate.diffLayoutPreference)) {
    const mode = candidate.diffLayoutPreference.trim();
    if (mode === 'dynamic' || mode === 'inline' || mode === 'side-by-side') {
      result.diffLayoutPreference = mode;
    }
  }
  if (isString(candidate.gitChangesViewMode)) {
    const mode = candidate.gitChangesViewMode.trim();
    if (mode === 'flat' || mode === 'tree') {
      result.gitChangesViewMode = mode;
    }
  }
  if (isString(candidate.toolJsonViewMode)) {
    const mode = candidate.toolJsonViewMode.trim();
    if (mode === 'summary' || mode === 'formatted' || mode === 'raw') {
      result.toolJsonViewMode = mode;
    }
  }
  const conversationMapVisibility = conversationMapVisibilitySchema.safeParse(candidate.conversationMapVisibility);
  if (conversationMapVisibility.success) result.conversationMapVisibility = conversationMapVisibility.data;
  if (isBoolean(candidate.directoryShowHidden)) {
    result.directoryShowHidden = candidate.directoryShowHidden;
  }
  if (isBoolean(candidate.filesViewShowGitignored)) {
    result.filesViewShowGitignored = candidate.filesViewShowGitignored;
  }
  if (isString(candidate.openInAppId)) {
    const trimmed = candidate.openInAppId.trim();
    if (trimmed.length > 0) {
      result.openInAppId = trimmed;
    }
  }

  const skillCatalogs = sanitizeSkillCatalogs(candidate.skillCatalogs);
  if (skillCatalogs) {
    result.skillCatalogs = skillCatalogs;
  }

}
