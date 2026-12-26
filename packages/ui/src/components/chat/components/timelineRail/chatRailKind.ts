export const CHAT_RAIL_KINDS = ['timeline', 'prompt'] as const;
export const MOBILE_TIMELINE_WIDTH = { min: 10, max: 36, default: 14 } as const;

export type ChatRailKind = (typeof CHAT_RAIL_KINDS)[number];
