import React from 'react';
import { Icon } from '@/components/icon/Icon';
import { Button } from '@/components/ui/button';
import { useOnDemandComponent } from '@/hooks/useOnDemandComponent';
import { useI18n } from '@/lib/i18n';
import { useUIStore } from '@/stores/useUIStore';
import { ChatFileActionContext } from './chatFileActionContext';

const loadEditor = () => import('@/components/chat/chatFileEditor/ChatFileEditor').then(module => module.ChatFileEditor);

function isLocalPath(path: string) {
  return Boolean(path.trim()) && !/^\s*(?:[/\\]{2}|[a-z][a-z\d+.-]+:)/i.test(path);
}

export function ChatFileActions({ sessionID, children }: React.PropsWithChildren<{ sessionID: string }>) {
  const enabled = useUIStore(state => state.allowChatFileEditing === true);
  const [path, setPath] = React.useState<string | null>(null);
  const open = React.useCallback((target: string) => {
    if (isLocalPath(target)) setPath(target);
  }, []);
  const close = React.useCallback(() => setPath(null), []);
  const ChatFileEditor = useOnDemandComponent(path !== null, loadEditor, close);
  return (
    <ChatFileActionContext.Provider value={enabled && sessionID ? open : null}>
      {children}
      {path && ChatFileEditor && <ChatFileEditor sessionID={sessionID} path={path} onClose={close} />}
    </ChatFileActionContext.Provider>
  );
}

export function ChatFileAction({ path }: { path: string }) {
  const open = React.useContext(ChatFileActionContext);
  return open && isLocalPath(path) ? <EditButton open={open} path={path} /> : null;
}

function EditButton({ path, open }: { path: string; open: (path: string) => void }) {
  const { t } = useI18n();
  const label = t('chat.fileAction.edit', { path });
  return (
    <Button
      variant="ghost"
      size="xs"
      className="shrink-0 align-middle text-muted-foreground"
      title={label}
      aria-label={label}
      data-message-image-export-exclude="true"
      data-export-ignore
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
        open(path);
      }}
    >
      <Icon name="edit" className="size-3.5" />
    </Button>
  );
}
