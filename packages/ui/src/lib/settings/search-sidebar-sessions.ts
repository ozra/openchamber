import type { SettingsSearchItem } from './search';

export const SIDEBAR_SESSION_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'sessions.show-chats',
    page: 'sessions',
    titleKey: 'settings.openchamber.defaults.field.showChats',
    keywords: ['chats', 'sidebar', 'hide', 'show', 'section'],
    isAvailable: (ctx) => !ctx.isVSCode,
  },
  {
    id: 'sessions.show-subagents',
    page: 'sessions',
    titleKey: 'settings.openchamber.defaults.field.showSubagents',
    descriptionKey: 'settings.openchamber.defaults.field.showSubagentsInfo',
    keywords: ['subagent', 'sub-agent', 'sidebar', 'hide', 'show', 'children', 'tree'],
  },
  {
    id: 'sessions.work-auto-done',
    page: 'sessions',
    titleKey: 'settings.openchamber.sessionWork.field.autoDone',
    descriptionKey: 'settings.openchamber.sessionWork.field.autoDoneInfo',
    keywords: ['in work', 'auto', 'done', 'settle', 'inactive', 'days', 'clear'],
  },
  {
    id: 'sessions.work-done-hint',
    page: 'sessions',
    titleKey: 'settings.openchamber.sessionWork.field.doneHint',
    descriptionKey: 'settings.openchamber.sessionWork.field.doneHintInfo',
    keywords: ['in work', 'done', 'looks done', 'hint', 'grey', 'check', 'small model', 'jev'],
  },
  {
    id: 'sessions.mobile-session-menu',
    page: 'sessions',
    titleKey: 'settings.openchamber.sidebar.sessionMenu',
    descriptionKey: 'settings.openchamber.sidebar.sessionMenuInfo',
    keywords: ['floating grid', 'list', 'tap', 'long press', 'actions'],
    isAvailable: (ctx) => ctx.isMobile,
  },
  {
    id: 'sessions.mobile-session-grid-labels',
    page: 'sessions',
    titleKey: 'settings.openchamber.sidebar.sessionMenuLabels',
    keywords: ['session menu', 'grid labels', 'icons', 'text'],
    isAvailable: (ctx) => ctx.isMobile,
  },
  {
    id: 'sessions.show-archive-button',
    page: 'sessions',
    titleKey: 'settings.openchamber.sidebar.showArchiveButton',
    descriptionKey: 'settings.openchamber.sidebar.showArchiveButtonInfo',
    keywords: ['archive', 'delete', 'shift', 'sidebar', 'row', 'button', 'hide', 'show'],
    isAvailable: (ctx) => !ctx.isMobile,
  },
];
