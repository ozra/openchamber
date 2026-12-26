import type { SettingsSearchItem } from './search';

export const APPEARANCE_DENSITY_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'appearance.mobile-zoom',
    page: 'appearance',
    isAvailable: (ctx) => ctx.isMobile,
    titleKey: 'settings.openchamber.visual.field.mobileZoom',
    descriptionKey: 'settings.openchamber.visual.field.mobileZoomInfo',
    keywords: ['zoom', 'scale', 'interface size', 'text size', 'mobile'],
  },
  {
    id: 'appearance.spacing-density',
    page: 'appearance',
    titleKey: 'settings.openchamber.visual.field.spacingDensity',
    descriptionKey: 'settings.openchamber.visual.field.spacingDensityInfo',
    keywords: ['density', 'compact', 'comfortable', 'spacing'],
  },
  {
    id: 'appearance.relative-line-density',
    page: 'appearance',
    titleKey: 'settings.openchamber.visual.field.relativeLineDensity',
    descriptionKey: 'settings.openchamber.visual.field.relativeLineDensityInfo',
    keywords: ['line height', 'line spacing', 'leading', 'tight', 'loose'],
  },
];

export const CHAT_RAIL_SEARCH_ITEMS: readonly SettingsSearchItem[] = [
  {
    id: 'chat.prompt-navigator',
    page: 'chat',
    titleKey: 'settings.openchamber.visual.field.chatRail',
    keywords: ['prompt', 'navigator', 'navigation', 'timeline', 'rail', 'scroll'],
  },
  {
    id: 'chat.mobile-timeline-width',
    isAvailable: (ctx) => ctx.isMobile,
    page: 'chat',
    titleKey: 'settings.openchamber.visual.field.mobileTimelineWidth',
    descriptionKey: 'settings.openchamber.visual.field.mobileTimelineWidthInfo',
    keywords: ['timeline width', 'rail width', 'mobile', 'tap target'],
  },
  {
    id: 'chat.conversation-map',
    isAvailable: (ctx) => !ctx.isMobile,
    page: 'chat',
    titleKey: 'settings.openchamber.visual.field.conversationMapVisibility',
    keywords: ['timeline', 'rail', 'map', 'preview', 'excerpt', 'hover', 'minimap'],
  },
];
