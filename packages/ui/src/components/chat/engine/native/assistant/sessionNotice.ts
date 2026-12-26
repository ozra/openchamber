import { animate, type AnimationPlaybackControls } from 'motion';
import type { IconName } from '@/components/icon/icons';
import { buttonVariants } from '@/components/ui/button-variants';
import { conversationColor, toolColor } from '@/lib/conversationColors';
import { isInvisibleText } from '@/lib/invisibleText';
import { noticeClass } from '@/lib/opencode/conversationClass';
import type { ToolPart } from '@/lib/opencode/model';
import type { SessionNotice } from '@/lib/opencode/session-notices';
import { afterDelay } from '@/lib/timing/afterDelay';
import { cn } from '@/lib/utils';
import { dispatchRowExpand } from '../../../lib/scroll/timelineScrollIntent';
import { isLocalPath } from '../../../chatFileEditor/chatFileActionContext';
import { el, iconElement, islandHost, syncAttribute, syncChildren, syncClass, syncText } from '../dom';
import type { I18nValue, NativeContext } from '../types';
import { mountSessionNoticeDetails } from './sessionNoticeDetails';
import { getReasoningSummary, REASONING_TITLE_CLASS } from '../../../message/parts/reasoningPresentation';
import { SESSION_NOTICE_ROW_TEXT_CLASS, sessionNoticeLine, type SessionNoticeLine } from '../../../message/sessionNoticePresentation';

const rowText = SESSION_NOTICE_ROW_TEXT_CLASS;
const descriptionText = 'min-w-0 truncate';
const iconSize = 'h-3.5 w-3.5';
const durationMs = 200;
let nextDetailId = 0;

function description(className: string, attrs?: Record<string, string>) {
    const span = el('span', className, attrs);
    span.style.color = 'var(--tools-description)';
    return span;
}

function syncIcon(wrapper: HTMLElement, icon: IconName, className = iconSize) {
    if (wrapper.querySelector('use')?.getAttribute('href') !== `#oc-${icon}`) wrapper.replaceChildren(iconElement(icon, className));
    else if (wrapper.firstElementChild) syncAttribute(wrapper.firstElementChild, 'class', cn('remixicon', className));
}

function noticeHref(url: string): string {
    try {
        if (new URL(url).protocol === 'javascript:') return "javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')";
    } catch {
        return url;
    }
    return url;
}

function createNoticeLine(mode: 'plain' | 'link', openLink: (url: string) => void, instructionId?: string) {
    const baseClass = 'flex w-full min-w-0 items-center gap-1.5';
    const element = mode === 'link'
        ? el('a', `group/notice ${baseClass} rounded-xl py-1.5 sm:py-1 ps-px pe-2 text-start focus-visible:outline-none`, { target: '_blank', rel: 'noopener noreferrer' })
        : el('div', `${baseClass} py-1.5 sm:py-1 ps-px pe-2`);
    const icon = el('span', 'flex-shrink-0');
    icon.style.color = 'var(--tools-icon)';
    const title = el('span', `${rowText} ${mode === 'link' ? 'flex-shrink-0 font-normal group-hover/notice:underline group-focus-visible/notice:underline' : descriptionText}`,
        mode === 'plain' ? { dir: 'auto' } : undefined);
    if (instructionId) {
        element.dataset.reasoningBlockId = instructionId;
        title.className = `${rowText} min-w-0 font-sans tabular-nums [overflow-wrap:anywhere]`;
    }
    const changes = description(`${rowText} ${descriptionText}`);
    let url = '';
    const click = (event: MouseEvent) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        openLink(url);
    };
    element.append(icon, title);
    if (element instanceof HTMLAnchorElement) {
        element.append(changes);
        element.addEventListener('click', click);
    }
    return {
        element,
        update(line: Extract<SessionNoticeLine, { mode: 'plain' | 'link' }>, color: string) {
            if (title.style.color !== color) title.style.color = color;
            syncIcon(icon, line.icon, cn(iconSize, line.iconClass));
            syncText(title, line.title);
            if (line.mode === 'link') {
                url = line.url;
                syncAttribute(element, 'href', noticeHref(url));
                syncAttribute(changes, 'title', line.description);
                syncText(changes, line.description);
            } else {
                syncAttribute(title, 'title', line.title);
            }
        },
        dispose() {
            if (element instanceof HTMLAnchorElement) element.removeEventListener('click', click);
            element.remove();
        },
    };
}

function createDisclosure(blockId: string, group: Extract<SessionNoticeLine, { mode: 'folded' }>['group']) {
    const truncateTitle = group === 'page' || group === 'instruction';
    const element = el('div', undefined, { 'data-reasoning-block-id': blockId, 'data-message-text-export-root': 'true' });
    const id = `oc-notice-detail-${++nextDetailId}`;
    const button = el('div', 'group/tool flex gap-1.5 pe-2 ps-px py-1.5 sm:py-1 rounded-xl cursor-pointer items-center', { role: 'button', tabindex: '0', 'aria-controls': id });
    const heading = el('div', 'flex items-center gap-1.5 min-w-0 max-w-full');
    const icons = el('div', 'relative h-3.5 w-3.5 flex-shrink-0 cursor-pointer');
    const icon = el('div');
    const arrow = el('div');
    icon.style.color = arrow.style.color = 'var(--tools-icon)';
    icons.append(icon, arrow);
    const title = el('span', REASONING_TITLE_CLASS);
    heading.append(icons, title);
    const count = group === 'instruction' ? description(`${rowText} shrink-0 tabular-nums`, { dir: 'auto' }) : undefined;
    if (count) heading.append(count);
    const summaryBox = el('div', `flex items-center gap-1 flex-1 min-w-0 ${rowText}`);
    summaryBox.style.color = 'var(--tools-description)';
    const excerpt = description(`${descriptionText} ${rowText}`);
    const empty = el('span', 'min-w-0 flex-1');
    button.append(heading);
    if (!count) button.append(summaryBox);
    element.append(button);

    let expanded = false;
    let text: string | undefined;
    let note: string | undefined;
    let summary = '';
    let context: NativeContext;
    let body: ReturnType<typeof buildBody> | undefined;
    let edit: HTMLButtonElement | undefined;

    function updateEdit(path: string | undefined) {
        const open = context.assistant?.editFile;
        if (!open || !path || !isLocalPath(path)) {
            if (edit) {
                edit.onclick = null;
                edit.remove();
                edit = undefined;
                element.classList.remove('relative');
                button.classList.replace('pe-10', 'pe-2');
            }
            return;
        }
        if (!edit) {
            element.classList.add('relative');
            button.classList.replace('pe-2', 'pe-10');
            edit = el('button', cn(buttonVariants({ variant: 'ghost', size: 'xs',
                className: 'absolute inset-e-0 top-1 text-muted-foreground' })), {
                type: 'button', 'data-slot': 'button', 'data-size': 'xs', 'data-message-image-export-exclude': 'true', 'data-export-ignore': 'true',
            });
            edit.append(iconElement('edit', 'size-3.5'));
            button.after(edit);
        }
        const label = context.i18n.t('chat.fileAction.edit', { path });
        syncAttribute(edit, 'aria-label', label);
        syncAttribute(edit, 'data-row-tooltip', label);
        edit.onclick = event => {
            event.preventDefault();
            event.stopPropagation();
            open(path);
        };
    }

    function paintDisclosure() {
        if (truncateTitle) syncClass(title, cn(REASONING_TITLE_CLASS, !expanded && descriptionText, count && 'min-w-0 [overflow-wrap:anywhere]'));
        syncAttribute(button, 'aria-expanded', String(expanded));
        syncAttribute(button, 'aria-label', context.i18n.t(expanded ? 'chat.sessionNotice.hideDetails' : 'chat.sessionNotice.showDetails'));
        syncClass(icon, cn('absolute inset-0 transition-opacity', expanded ? 'opacity-0' : 'group-hover/tool:opacity-0'));
        syncClass(arrow, cn('absolute inset-0 transition-opacity flex items-center justify-center', expanded ? 'opacity-100' : 'opacity-0 group-hover/tool:opacity-100'));
        syncIcon(arrow, expanded ? 'arrow-down-s' : 'arrow-right-s');
        syncChildren(summaryBox, [!expanded && summary ? excerpt : empty]);
    }

    function buildBody(value: string) {
        const region = el('div', undefined, { id });
        region.style.height = '0px';
        region.style.overflow = 'hidden';
        region.style.setProperty('overflow-anchor', 'none');
        const frame = el('div', 'relative ms-2 ps-3 pt-1 pb-2');
        const line = el('span', 'absolute cursor-pointer', { 'aria-hidden': 'true' });
        line.style.cssText = 'inset-inline-start: -6px; top: 0px; bottom: 0px; width: 12px';
        const stroke = el('span', 'absolute w-px');
        stroke.style.cssText = 'inset-inline-start: 6px; top: 0px; bottom: 0px; background-color: var(--tools-border)';
        line.append(stroke);
        const host = islandHost();
        frame.append(line, host);
        region.append(frame);
        element.append(region);

        let animation: AnimationPlaybackControls | undefined;
        let cancelClose: (() => void) | undefined;
        let mounted = false;

        function move() {
            if (!mounted) return;
            animation?.stop();
            region.style.overflow = 'hidden';
            region.style.height = expanded ? '0px' : `${region.scrollHeight}px`;
            const next = animate(region, { height: expanded ? 'auto' : '0px' }, { duration: durationMs / 1000, ease: 'easeOut' });
            animation = next;
            void next.finished.then(() => {
                if (animation !== next) return;
                animation = undefined;
                if (expanded) {
                    region.style.height = 'auto';
                    region.style.overflow = 'visible';
                }
            }).catch(() => undefined);
        }

        const details = mountSessionNoticeDetails(host, context.islands, value, note, blockId, () => {
            mounted = true;
            if (expanded) move();
        });
        const click = (event: MouseEvent) => { event.stopPropagation(); toggle(); };
        line.addEventListener('click', click);
        return {
            update: details.update,
            paint() {
                cancelClose?.();
                cancelClose = undefined;
                region.setAttribute('aria-hidden', String(!expanded));
                frame.style.opacity = expanded ? '1' : '0';
                frame.style.transform = expanded ? 'translateY(0)' : 'translateY(-4px)';
                frame.style.transition = 'opacity 180ms ease-out, transform 180ms ease-out';
                move();
                if (!expanded) {
                    cancelClose = afterDelay(durationMs, () => {
                        clearBody();
                        context.islands.requestCommit?.();
                    });
                }
            },
            dispose() {
                cancelClose?.();
                const running = animation;
                animation = undefined;
                running?.stop();
                line.removeEventListener('click', click);
                details.dispose();
                region.remove();
            },
        };
    }

    function clearBody() {
        body?.dispose();
        body = undefined;
    }

    function toggle() {
        if (text === undefined) return;
        if (!expanded) dispatchRowExpand(element);
        expanded = !expanded;
        paintDisclosure();
        body ??= buildBody(text);
        body.paint();
        context.islands.requestCommit?.();
    }

    function keyDown(event: KeyboardEvent) {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        toggle();
    }

    button.addEventListener('click', toggle);
    button.addEventListener('keydown', keyDown);
    return {
        element,
        reveal() { if (!expanded) toggle(); },
        update(line: Extract<SessionNoticeLine, { mode: 'folded' }>, color: string, nextContext: NativeContext, path?: string) {
            if (title.style.color !== color) title.style.color = color;
            context = nextContext;
            updateEdit(path);
            if (isInvisibleText(line.text)) {
                clearBody();
                text = undefined;
                element.remove();
                return;
            }
            if (text !== line.text || note !== line.note) {
                text = line.text;
                note = line.note;
                summary = line.group === 'instruction' ? '' : getReasoningSummary(text);
                syncText(excerpt, summary);
                syncAttribute(excerpt, 'title', summary);
                body?.update(text, note);
                if (expanded && !body) {
                    body = buildBody(text);
                    body.paint();
                }
            }
            syncText(title, line.title);
            if (count) syncText(count, line.count ?? '');
            if (truncateTitle) syncAttribute(title, 'title', line.title);
            syncIcon(icon, line.icon, cn(iconSize, line.iconClass));
            paintDisclosure();
        },
        get visible() { return text !== undefined; },
        dispose() {
            button.removeEventListener('click', toggle);
            button.removeEventListener('keydown', keyDown);
            if (edit) edit.onclick = null;
            clearBody();
            element.remove();
        },
    };
}

export function createSessionNotice(blockId: string) {
    const node = document.createComment('');
    let row: ReturnType<typeof createNoticeLine> | undefined;
    let folded: ReturnType<typeof createDisclosure> | undefined;
    let kind: 'plain' | 'link' | 'instructionInfo' | Extract<SessionNoticeLine, { mode: 'folded' }>['group'] | undefined;
    let part: ToolPart | undefined;
    let t: I18nValue['t'] | undefined;
    let context: NativeContext | undefined;

    return {
        node,
        get element() { return row?.element ?? (folded?.visible ? folded.element : undefined); },
        reveal() { folded?.reveal(); },
        update(nextPart: ToolPart, notice: SessionNotice, nextContext: NativeContext) {
            const same = part === nextPart && t === nextContext.i18n.t && context?.assistant?.repositoryUrls === nextContext.assistant?.repositoryUrls
                && context?.assistant?.editFile === nextContext.assistant?.editFile;
            context = nextContext;
            if (same) return;
            part = nextPart;
            t = context.i18n.t;
            const line = sessionNoticeLine(notice, t, context.assistant?.repositoryUrls);
            const color = notice.kind === 'command-failed' ? toolColor('shell') : conversationColor(noticeClass(notice));
            const nextKind = line.mode === 'folded' ? line.group : notice.kind === 'instruction' ? 'instructionInfo' : line.mode;
            if (kind !== nextKind) {
                row?.dispose();
                folded?.dispose();
                row = folded = undefined;
                kind = nextKind;
            }
            if (line.mode === 'folded') {
                folded ??= createDisclosure(blockId, line.group);
                folded.update(line, color, context, notice.kind === 'instruction' ? notice.path : undefined);
            } else {
                row ??= createNoticeLine(line.mode, (url) => context?.assistant?.openNoticeLink(url), notice.kind === 'instruction' ? blockId : undefined);
                row.update(line, color);
            }
        },
        dispose() {
            row?.dispose();
            folded?.dispose();
        },
    };
}
