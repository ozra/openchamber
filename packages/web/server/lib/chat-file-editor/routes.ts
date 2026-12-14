import { createHash } from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { z } from 'zod';
import { isEnterpriseMode } from '../enterprise-mode.js';
import { isAgentFile } from '../instruction-viewer/agent-file.js';
import { databasePath, type registerInstructionViewerRoutes } from '../instruction-viewer/routes.js';
import type { Router } from '../shared/http-contracts.js';
import { isSpaceDirectory, isSpaceRequest } from '../spaces/dispatcher.js';
import { editFile, EditorError, maxBytes } from './files.js';
import { referenced } from './references.js';
import { privilegedEdit } from './privileged.js';

type Dependencies = Pick<Parameters<typeof registerInstructionViewerRoutes>[1],
  'uiAuth' | 'tunnelAuth' | 'getSession' | 'managedEnvironment' | 'client'> & {
    settings: () => Promise<{ allowChatFileEditing?: boolean; allowPrivilegedChatFileEditing?: boolean }>;
  };

const request = z.strictObject({
  path: z.string().min(1).max(4096).refine(name => name.trim() === name && !/[\p{Cc}\p{Cf}\\]|^[a-z][\w+.-]*:/iu.test(name)),
  privileged: z.boolean(),
});
const save = request.extend({
  version: z.string().min(1).max(512), text: z.string().max(maxBytes), confirmedOutside: z.boolean(),
});

export function registerChatFileEditorRoutes(app: Pick<Router, 'post'>, deps: Dependencies) {
  for (const action of ['open', 'save']) {
    app.post(`/api/chat-file-editor/:sessionID/${action}`, express.json({ limit: action === 'save' ? '7mb' : '32kb' }), async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const denied = () => res.status(403).json({ error: 'denied' });
      try {
        const { sessionID } = req.params;
        if (!sessionID || !/^ses_[A-Za-z0-9_-]{1,128}$/.test(sessionID)
          || !req.is('application/json') || isSpaceRequest(req) || isEnterpriseMode()
          || deps.tunnelAuth.classifyRequestScope(req) !== 'local' || !deps.uiAuth.enabled
          || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
          || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) return denied();
        const auth = await deps.uiAuth.resolveAuthContext(req, res, { allowUrlToken: false, allowClientAuth: false });
        if (auth?.type !== 'session' || !auth.token) return denied();
        const edit = (action === 'save' ? save : request).safeParse(req.body);
        if (!edit.success) return res.status(400).json({ error: 'unsupported' });
        const env = deps.managedEnvironment();
        const dbPath = env && databasePath(env);
        const settings = await deps.settings();
        if (!dbPath || settings.allowChatFileEditing !== true
          || (edit.data.privileged && settings.allowPrivilegedChatFileEditing !== true)) return denied();
        const session = await deps.getSession(sessionID);
        const { directory, workspaceID } = session.location;
        if (session.id !== sessionID || workspaceID !== undefined || !path.isAbsolute(directory)
          || isSpaceDirectory(directory) || isSpaceDirectory(path.resolve(directory, edit.data.path))
          || (!await referenced(dbPath, sessionID, directory, edit.data.path)
            && !await isAgentFile(directory, env, edit.data.path, deps.client(directory)))
          || env !== deps.managedEnvironment()) return denied();
        const binding = createHash('sha256').update(JSON.stringify([auth.token, sessionID, directory, edit.data.path])).digest('hex');
        const perform = edit.data.privileged ? privilegedEdit : editFile;
        return res.json(await perform(directory, edit.data, binding));
      } catch (cause) {
        const code = cause instanceof Error && 'code' in cause ? cause.code : undefined;
        if (code === 'EPERM' || code === 'EACCES' || code === 'EROFS') return denied();
        const error = cause instanceof EditorError ? cause.message : 'unavailable';
        return res.status(error === 'conflict' ? 409 : error === 'denied' ? 403 : 400).json({ error });
      }
    });
  }
}
