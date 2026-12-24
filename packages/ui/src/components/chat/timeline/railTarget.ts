type Target = { id: string; reveal?: () => void };
const targets = new WeakMap<Element, Target>();

export function registerRailTarget(element: Element, id: string, reveal?: () => void) {
    if (targets.get(element)?.id !== id) targets.set(element, { id, reveal });
}

export function findRailTarget(container: HTMLElement, messageId: string, partId?: string) {
    const message = `[data-message-id="${CSS.escape(messageId)}"]`;
    if (partId === undefined) {
        for (const row of container.querySelectorAll<HTMLElement>('[data-notice-row]')) {
            if (targets.get(row)?.id === messageId) return row;
        }
        return container.querySelector<HTMLElement>(message);
    }
    for (const content of container.querySelectorAll(`${message} .message-content-text`)) {
        for (const child of content.children) {
            if (targets.get(child)?.id !== partId) continue;
            const element = child.hasAttribute('data-oc-island') ? child.firstElementChild : child;
            if (element instanceof HTMLElement) return element;
        }
    }
    return null;
}

export function revealRailTarget(element: HTMLElement) {
    targets.get(element)?.reveal?.();
}
