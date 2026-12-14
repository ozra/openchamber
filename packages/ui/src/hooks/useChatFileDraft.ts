import React from 'react';
import { captureRuntimeInstance } from '@/lib/runtime-switch';
import { fileRequest, type ChatFile, type FileFailure } from '@/components/chat/chatFileEditor/fileRequest';

export function useChatFileDraft(sessionID: string, path: string, privileged: boolean, allowed: boolean) {
  const [currentRuntime] = React.useState(captureRuntimeInstance);
  const [file, setFile] = React.useState<ChatFile | null>(null);
  const [draft, setDraft] = React.useState('');
  const [error, setError] = React.useState<FileFailure['error'] | null>(null);

  React.useEffect(() => {
    if (file || !allowed || !currentRuntime()) return;
    const controller = new AbortController();
    const { signal } = controller;
    void fileRequest(sessionID, path, { action: 'open', privileged, signal }).then((result) => {
      if (signal.aborted || !currentRuntime()) return;
      if ('error' in result) {
        setError(result.error);
        return;
      }
      setError(null);
      setFile(result);
      setDraft(result.text);
    });
    return () => controller.abort();
  }, [allowed, currentRuntime, file, path, privileged, sessionID]);

  return { currentRuntime, file, setFile, draft, setDraft, error, setError };
}
