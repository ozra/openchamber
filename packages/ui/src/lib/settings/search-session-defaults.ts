import { getChatsRoot } from '@/lib/chatDirectories';
import type { SettingsSearchItem } from './search';

export const SESSION_DEFAULTS_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'sessions.default-model',
    page: 'sessions',
    titleKey: 'settings.openchamber.defaults.field.defaultModel',
    keywords: ['model', 'provider', 'new sessions', 'thinking', 'reasoning', 'variant'],
  },
  {
    id: 'sessions.fallback-model',
    page: 'sessions',
    titleKey: 'settings.openchamber.defaults.field.fallbackModel',
    descriptionKey: 'settings.openchamber.defaults.field.fallbackModelInfo',
    keywords: ['fallback', 'backup', 'usage limit', 'quota', 'rate limit', 'model', 'thinking'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'sessions.default-agent',
    page: 'sessions',
    titleKey: 'settings.openchamber.defaults.field.defaultAgent',
    keywords: ['agent', 'new sessions'],
  },
  {
    id: 'sessions.pick-project',
    page: 'sessions',
    titleKey: 'settings.openchamber.defaults.field.pickProject',
    descriptionKey: 'settings.openchamber.defaults.field.pickProjectInfo',
    keywords: ['project picker', 'choose project', 'require project', 'new session', 'chat'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'sessions.project-picker-focus',
    page: 'sessions',
    titleKey: 'settings.openchamber.defaults.field.projectPickerFocus',
    descriptionKey: 'settings.openchamber.defaults.field.projectPickerFocusInfo',
    keywords: ['new session', 'autofocus', 'keyboard', 'search', 'list'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'sessions.quick-project',
    page: 'sessions',
    titleKey: 'settings.quickSessions.project',
    descriptionKey: 'settings.quickSessions.info',
    keywords: ['quick sessions', 'mobile', 'shortcuts', 'project'],
    isAvailable: (ctx) => ctx.isMobile,
  },
  {
    id: 'sessions.quick-new',
    page: 'sessions',
    titleKey: 'settings.quickSessions.new',
    keywords: ['quick sessions', 'mobile', 'shortcut', 'keyboard', 'typing'],
    isAvailable: (ctx) => ctx.isMobile,
  },
  {
    id: 'sessions.quick-dictation',
    page: 'sessions',
    titleKey: 'settings.quickSessions.dictation',
    keywords: ['quick sessions', 'mobile', 'shortcut', 'dictation', 'microphone', 'voice'],
    isAvailable: (ctx) => ctx.isMobile,
  },
  {
    id: 'sessions.chats-default-model',
    page: 'sessions',
    titleKey: 'settings.openchamber.defaults.field.chatsDefaultModel',
    keywords: ['chats', 'chat', 'model', 'provider', 'thinking', 'reasoning', 'variant', 'no project'],
    isAvailable: (ctx) => !ctx.isVSCode && getChatsRoot() !== null,
  },
  {
    id: 'sessions.chats-default-agent',
    page: 'sessions',
    titleKey: 'settings.openchamber.defaults.field.chatsDefaultAgent',
    keywords: ['chats', 'chat', 'agent', 'no project'],
    isAvailable: (ctx) => !ctx.isVSCode && getChatsRoot() !== null,
  },
];
