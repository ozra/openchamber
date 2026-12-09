export const CONVERSATION_MAP_VISIBILITIES = ['always', 'whenRoom', 'off'] as const;

export type ConversationMapVisibility = (typeof CONVERSATION_MAP_VISIBILITIES)[number];

const MAP_EXTENT_SIZES_REM = {
    boxWidth: 13,
    promptOffset: 2.5,
    boxMargin: 0.75,
    boxViewportRem: 10.75,
};

export const CONVERSATION_MAP_BOX_WIDTH_CSS = `min(${MAP_EXTENT_SIZES_REM.boxWidth}rem, 100vw - ${MAP_EXTENT_SIZES_REM.boxViewportRem}rem)`;
export const CONVERSATION_MAP_PROMPT_OFFSET_CSS = `${MAP_EXTENT_SIZES_REM.promptOffset}rem`;

type ConversationMapExtentMetrics = {
    readonly [Key in keyof typeof MAP_EXTENT_SIZES_REM]: number;
};

export const resolveConversationMapExtentMetrics = (rootFontPx: number): ConversationMapExtentMetrics => ({
    boxWidth: MAP_EXTENT_SIZES_REM.boxWidth * rootFontPx,
    promptOffset: MAP_EXTENT_SIZES_REM.promptOffset * rootFontPx,
    boxMargin: MAP_EXTENT_SIZES_REM.boxMargin * rootFontPx,
    boxViewportRem: MAP_EXTENT_SIZES_REM.boxViewportRem * rootFontPx,
});

const measureMapExtent = (metrics: ConversationMapExtentMetrics, viewportWidth: number): number => (
    Math.min(metrics.boxWidth, viewportWidth - metrics.boxViewportRem) + metrics.boxMargin + metrics.promptOffset
);

export type ConversationMapRoom = {
    available: number;
    viewportWidth: number;
};

export const conversationMapShowsBoxes = (
    visibility: ConversationMapVisibility,
    room: ConversationMapRoom | null,
    metrics: ConversationMapExtentMetrics,
): boolean => {
    if (visibility === 'off') return false;
    if (visibility === 'always') return true;
    return room !== null && room.available >= measureMapExtent(metrics, room.viewportWidth);
};

export const conversationMapBlanketWidth = (
    visibility: ConversationMapVisibility,
    room: ConversationMapRoom | null,
    metrics: ConversationMapExtentMetrics,
): number | null => {
    if (!room || !conversationMapShowsBoxes(visibility, room, metrics)) return null;
    const extent = measureMapExtent(metrics, room.viewportWidth);
    return room.available < extent ? extent : null;
};
