import React from 'react';
import { AppLinkConfirmDialog } from '@/components/chat/AppLinkConfirmDialog';
import { SnippetQuickCreateDialog } from '@/components/snippets/SnippetQuickCreateDialog';
import { GlobalQuestionDialogs } from '@/components/layout/GlobalQuestionDialogs';
import { NewSessionProjectPicker } from '@/components/session/NewSessionProjectPicker';
import { OpenCodeTrustDialog } from '@/components/projects/OpenCodeTrustDialog';

export const SharedAppDialogs: React.FC = () => (
  <>
    <AppLinkConfirmDialog />
    <SnippetQuickCreateDialog />
    <GlobalQuestionDialogs />
    <NewSessionProjectPicker />
    <OpenCodeTrustDialog />
  </>
);
