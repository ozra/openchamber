import { isCapacitorApp } from '@/lib/platform';
import { useComposerDockRequest, useDockedComposerAnchor } from '@/hooks/useDockedComposer';
import type { useComposerPreferences } from './useComposerPreferences';
import type { useComposerMobileShell } from './useComposerMobileShell';
import type { useComposerExpansion } from './useComposerExpansion';
import type { useComposerSessionScope } from './useComposerSessionScope';
import type { useComposerEditorState } from './useComposerEditorState';

type Dependencies = {
    preferences: Pick<ReturnType<typeof useComposerPreferences>, 'isMobile' | 'isTabletLayout'>;
    mobileShell: Pick<ReturnType<typeof useComposerMobileShell>, 'mobileComposerExpanded' | 'mobileComposerAlwaysExpanded' | 'mobileTextareaFocused'>;
    expansion: Pick<ReturnType<typeof useComposerExpansion>, 'isMobileExpanded'>;
    sessionScope: Pick<ReturnType<typeof useComposerSessionScope>, 'newSessionDraftOpen' | 'isBtwActive'>;
    editorState: Pick<ReturnType<typeof useComposerEditorState>, 'composerFormRef'>;
};

export function useComposerDocking({ preferences, mobileShell, expansion, sessionScope, editorState }: Dependencies) {
    const { isMobile, isTabletLayout } = preferences;
    const { mobileComposerExpanded, mobileComposerAlwaysExpanded, mobileTextareaFocused } = mobileShell;
    const { isMobileExpanded } = expansion;
    const { newSessionDraftOpen, isBtwActive } = sessionScope;
    const compactPhone = isMobile && !isTabletLayout && !isCapacitorApp() && mobileComposerExpanded
        && !mobileComposerAlwaysExpanded && !isMobileExpanded && !isBtwActive;
    const docked = useComposerDockRequest(
        isMobile && mobileComposerExpanded && !mobileComposerAlwaysExpanded && !isMobileExpanded && !newSessionDraftOpen,
    );
    useDockedComposerAnchor(docked, editorState.composerFormRef);

    const draftFormScrolls = isMobile && !isCapacitorApp() && newSessionDraftOpen && !isMobileExpanded
        && (mobileTextareaFocused || compactPhone);
    return { compactPhone, docked, draftFormScrolls, scrollsWithPage: docked || draftFormScrolls };
}
