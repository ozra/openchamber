export const CHAT_RAIL_KINDS = ['timeline', 'prompt'] as const;

export type ChatRailKind = (typeof CHAT_RAIL_KINDS)[number];
