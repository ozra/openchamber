import React from 'react';

export type DockComposer = (docked: boolean) => boolean;

export const ComposerDockContext = React.createContext<DockComposer | null>(null);

export const findComposerDock = (scroller: HTMLElement | null): HTMLElement | null => {
    if (!scroller || scroller.clientHeight === 0) return null;
    return scroller.querySelector<HTMLElement>('[data-composer-dock]');
};
