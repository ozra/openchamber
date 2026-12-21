import React from 'react';
import { EditorView } from '@codemirror/view';
import { Button } from '@/components/ui/button';
import { CodeMirrorEditor } from '@/components/ui/CodeMirrorEditor';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useThemeSystem } from '@/contexts/useThemeSystem';
import { createFlexokiCodeMirrorTheme } from '@/lib/codemirror/flexokiTheme';
import { useI18n } from '@/lib/i18n';
import { useChatFileDraft } from '@/hooks/useChatFileDraft';
import { useUIStore } from '@/stores/useUIStore';
import { fileRequest } from './fileRequest';

type Props = { sessionID: string; path: string; onClose: () => void };

export function ChatFileEditor(props: Props) {
  return <Editor key={JSON.stringify([props.sessionID, props.path])} {...props} />;
}

function Editor({ sessionID, path, onClose }: Props) {
  const { t } = useI18n();
  const { currentTheme } = useThemeSystem();
  const enabled = useUIStore((state) => state.allowChatFileEditing);
  const canElevate = useUIStore((state) => state.allowPrivilegedChatFileEditing);
  const [privileged, setPrivileged] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [prompt, setPrompt] = React.useState<'save' | 'discard' | null>(null);
  const allowed = enabled && (!privileged || canElevate);
  const { currentRuntime, file, setFile, draft, setDraft, error, setError } = useChatFileDraft(sessionID, path, privileged, allowed);
  const dirty = file !== null && draft !== file.text;
  const label = t('chat.fileEditor.contents');
  const extensions = React.useMemo(() => [
    createFlexokiCodeMirrorTheme(currentTheme),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ 'aria-label': label }),
  ], [currentTheme, label]);

  const save = async () => {
    if (!file || !dirty || saving || !allowed || !currentRuntime()) return;
    if ((file.outside || file.privileged) && prompt !== 'save') {
      setPrompt('save');
      return;
    }
    setPrompt(null);
    setSaving(true);
    setError(null);
    const result = await fileRequest(sessionID, path, {
      action: 'save', file, draft, confirmed: prompt === 'save',
    });
    setSaving(false);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setFile(result);
    setDraft(result.text);
  };

  const failure = !currentRuntime() ? 'runtimeChanged'
    : !enabled ? 'disabled'
    : !allowed ? 'privilegedDisabled'
    : error;
  return (
    <Dialog open onOpenChange={(open) => {
      if (open || saving || prompt) return;
      if (dirty) setPrompt('discard');
      else onClose();
    }}>
      <DialogContent className="h-[85dvh] min-w-0 max-w-4xl gap-3" showCloseButton={!saving}>
        <DialogHeader className="min-w-0 text-start">
          <DialogTitle className="pe-8">{t('chat.fileEditor.title')}</DialogTitle>
          <DialogDescription dir="ltr" className="max-h-[20dvh] select-text overflow-y-auto whitespace-pre-wrap font-mono [overflow-wrap:anywhere]">
            {file?.path ?? path}
          </DialogDescription>
          {(privileged || file?.outside) && (
            <div className="flex flex-wrap gap-x-3 typography-ui-label text-[var(--status-warning-text)]">
              {privileged && <span>{t('chat.fileEditor.privileged')}</span>}
              {file?.outside && <span>{t('chat.fileEditor.outside')}</span>}
            </div>
          )}
        </DialogHeader>
        {file ? (
          <div className="min-h-24 flex-1 overflow-hidden rounded-md border border-edge">
            <CodeMirrorEditor value={draft} onChange={setDraft} extensions={extensions} readOnly={saving || !allowed} />
          </div>
        ) : !failure && <p role="status">{t('common.loading')}</p>}
        {failure && <p role="alert" className="typography-ui-label text-[var(--status-error-text)]">{t(`chat.fileEditor.error.${failure}`)}</p>}
        <DialogFooter className="shrink-0">
          {!file && !privileged && enabled && canElevate && currentRuntime() && error === 'denied' && (
            <Button size="sm" variant="outline" onClick={() => { setError(null); setPrivileged(true); }}>
              {t('chat.fileEditor.elevate')}
            </Button>
          )}
          {file && (
            <Button size="sm" disabled={!dirty || saving || !allowed || !currentRuntime()} onClick={save}>
              {saving ? t('filesView.editor.saving') : t('filesView.editor.saveFile')}
            </Button>
          )}
        </DialogFooter>
        <Dialog open={prompt !== null} onOpenChange={(open) => { if (!open) setPrompt(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="pe-8">{prompt === 'discard' ? t('chat.fileEditor.confirmDiscard')
                : file?.outside ? t('chat.fileEditor.confirmOutside') : t('chat.fileEditor.confirmPrivileged')}</DialogTitle>
              <DialogDescription dir="ltr" className="select-text whitespace-pre-wrap font-mono [overflow-wrap:anywhere]">
                {file?.path}
              </DialogDescription>
              {privileged && <span className="typography-ui-label text-[var(--status-warning-text)]">{t('chat.fileEditor.privileged')}</span>}
            </DialogHeader>
            <DialogFooter>
              <Button size="sm" variant="outline" onClick={() => setPrompt(null)}>{t('dialog.common.actions.cancel')}</Button>
              {prompt === 'discard' ? (
                <Button size="sm" variant="destructive" onClick={onClose}>{t('filesView.unsaved.discard')}</Button>
              ) : (
                <Button size="sm" disabled={!allowed || !currentRuntime()} onClick={save}>{t('filesView.unsaved.saveChanges')}</Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
