import React from 'react';

import { cn } from '@/lib/utils';

import { CONVERSATION_MAP_BOX_WIDTH_CSS, CONVERSATION_MAP_PROMPT_OFFSET_CSS } from './conversationMapVisibility';
import {
    layoutConversationMap,
    type ConversationMapKind,
    type ConversationMapMetrics,
} from './layoutConversationMap';
import type { PlacedRailSpan } from './layoutRailSpans';

type ConversationMapProps = {
    placed: readonly PlacedRailSpan[];
    railHeight: number;
    metrics: ConversationMapMetrics;
    emptyPreviewLabel: string;
};

const BOX_WIDTH = CONVERSATION_MAP_BOX_WIDTH_CSS;
const PROMPT_OFFSET = CONVERSATION_MAP_PROMPT_OFFSET_CSS;
const DOT_SIZE_REM = 0.1875;
const DOT_INSET_REM = { prompt: 0.45, reply: 0.15 } satisfies Record<ConversationMapKind, number>;

const BOX_FILL = {
    prompt: 'bg-[color-mix(in_srgb,var(--surface-foreground)_18%,color-mix(in_srgb,var(--surface-background)_84%,transparent))]',
    reply: 'bg-[color-mix(in_srgb,var(--surface-foreground)_9%,color-mix(in_srgb,var(--surface-background)_84%,transparent))]',
} satisfies Record<ConversationMapKind, string>;
const TEXT_TONE = {
    prompt: 'text-[color-mix(in_srgb,var(--surface-foreground)_88%,transparent)]',
    reply: 'text-muted-foreground',
} satisfies Record<ConversationMapKind, string>;
const DOT_TONE = {
    prompt: 'bg-[color-mix(in_srgb,var(--surface-foreground)_88%,transparent)]',
    reply: 'bg-muted-foreground',
} satisfies Record<ConversationMapKind, string>;

export const ConversationMap = React.memo(function ConversationMap({ placed, railHeight, metrics, emptyPreviewLabel }: ConversationMapProps) {
    const { boxes, dots } = React.useMemo(
        () => layoutConversationMap(placed, railHeight, metrics),
        [metrics, placed, railHeight],
    );
    return (
        <div aria-hidden="true" data-timeline-conversation-map="" className="pointer-events-none absolute inset-y-0 inset-e-full z-20">
            {boxes.map((box) => {
                const { span } = placed[box.index];
                return (
                    <div
                        key={span.spanId}
                        className={cn(
                            'absolute me-3 flex h-5 -translate-y-1/2 items-center rounded-md px-2 typography-meta',
                            BOX_FILL[box.kind],
                            span.preview ? TEXT_TONE[box.kind] : 'text-muted-foreground',
                        )}
                        style={{
                            top: box.center,
                            insetInlineEnd: box.kind === 'prompt' ? PROMPT_OFFSET : 0,
                            width: BOX_WIDTH,
                        }}
                    >
                        <span className="truncate" dir="auto">{span.preview || emptyPreviewLabel}</span>
                    </div>
                );
            })}
            {dots.map((dot) => (
                <div
                    key={`${dot.kind}-${dot.center}`}
                    className={cn('absolute -translate-y-1/2 rounded-full', DOT_TONE[dot.kind])}
                    style={{
                        top: dot.center,
                        insetInlineEnd: `${DOT_INSET_REM[dot.kind]}rem`,
                        width: `${DOT_SIZE_REM}rem`,
                        height: `${DOT_SIZE_REM}rem`,
                    }}
                />
            ))}
        </div>
    );
});
