import { ScrollableOverlay } from '@/components/ui/ScrollableOverlay';
import { MarkdownRenderer } from '../../../MarkdownRenderer';
import { SESSION_NOTICE_ROW_TEXT_CLASS } from '../../../message/sessionNoticePresentation';
import type { IslandSink } from '../islandHub';

export function mountSessionNoticeDetails(host: HTMLElement, islands: IslandSink, text: string, note: string | undefined, blockId: string, onMount: () => void) {
    const ref = (node: HTMLDivElement | null) => { if (node) onMount(); };
    const body = (value: string, metadata?: string) => (
        <ScrollableOverlay as="div" outerClassName="max-h-[60vh]" className="p-0"
            useScrollShadow scrollShadowSize={36} userIntentOnly data-scrollable="true">
            <div ref={ref}>
                {metadata && <div dir="auto" className={`${SESSION_NOTICE_ROW_TEXT_CLASS} font-sans text-muted-foreground whitespace-pre-line [overflow-wrap:anywhere]`}>{metadata}</div>}
                <div data-message-text-export-source="true">
                    <MarkdownRenderer content={value} messageId={blockId} isAnimated={false} isStreaming={false} variant="assistant" />
                </div>
            </div>
        </ScrollableOverlay>
    );
    const handle = islands.mount(host, body(text, note));
    return { update: (value: string, metadata?: string) => handle.update(body(value, metadata)), dispose: () => handle.dispose() };
}
