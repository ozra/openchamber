import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { z } from 'zod';
import { isEnterpriseMode } from '../enterprise-mode.js';
import { isDesktopLocalClientRequest } from '../client-auth/desktop-local-token.js';
import { getBearerTokenFromRequest } from '../ui-auth/ui-auth.js';
import { allowsLocalDevOrigins, isLocalDevClientOrigin } from '../security/request-security.js';
import { isAgentFile } from '../instruction-viewer/agent-file.js';
import { databasePath, type registerInstructionViewerRoutes } from '../instruction-viewer/routes.js';
import type { Router } from '../shared/http-contracts.js';
import { isSpaceDirectory, isSpaceRequest } from '../spaces/dispatcher.js';
import { editFile, EditorError, maxBytes } from './files.js';
import { referenced } from './references.js';
import { privilegedEdit } from './privileged.js';
import { validDirectory, validEditorPath } from './paths.js';

type Dependencies = Pick<Parameters<typeof registerInstructionViewerRoutes>[1],
  'uiAuth' | 'tunnelAuth' | 'getSession' | 'managedEnvironment' | 'client'> & {
    settings: () => Promise<{ allowChatFileEditing?: boolean; allowPrivilegedChatFileEditing?: boolean }>;
  };

const request = z.strictObject({
  path: z.string().min(1).max(4096).refine(validEditorPath),
  privileged: z.boolean(),
});
const save = request.extend({
  version: z.string().min(1).max(512), text: z.string().max(maxBytes), confirmedOutside: z.boolean(),
  confirmedPrivileged: z.literal(true).optional(),
});

export function registerChatFileEditorRoutes(app: Pick<Router, 'post'>, deps: Dependencies) {
  const services = new WeakMap<NodeJS.ProcessEnv, string>();
  for (const action of ['open', 'save']) {
    app.post(`/api/chat-file-editor/:sessionID/${action}`, express.json({ limit: action === 'save' ? '7mb' : '32kb' }), async (req, res) => {
      res.set('Cache-Control', 'no-store');
      const denied = () => res.status(403).json({ error: 'denied' });
      try {
        const { sessionID } = req.params;
        if (!sessionID || !/^ses_[A-Za-z0-9_-]{1,128}$/.test(sessionID)
          || !req.is('application/json') || isSpaceRequest(req) || isEnterpriseMode()
          || deps.tunnelAuth.classifyRequestScope(req) !== 'local') return denied();
        const bearer = getBearerTokenFromRequest(req) ?? '';
        const desktop = isDesktopLocalClientRequest(bearer, req);
        const packaged = desktop && req.headers.origin === 'openchamber-ui://app';
        if (!packaged) {
          const site = req.headers['sec-fetch-site'];
          if (site && site !== 'same-origin') return denied();
          const origin = req.headers.origin;
          if (origin && new URL(origin).host !== req.headers.host
            && !(site === 'same-origin' && allowsLocalDevOrigins(process.env) && isLocalDevClientOrigin(origin))) return denied();
        }
        const auth = !desktop && deps.uiAuth.enabled
          ? await deps.uiAuth.resolveAuthContext(req, res, { allowUrlToken: false, allowClientAuth: false }) : null;
        const identity = desktop ? bearer : auth?.type === 'session' ? auth.token : null;
        if (!identity) return denied();
        const edit = (action === 'save' ? save : request).safeParse(req.body);
        if (!edit.success) return res.status(400).json({ error: 'unsupported' });
        const env = deps.managedEnvironment();
        const dbPath = env && databasePath(env);
        const settings = await deps.settings();
        if (!dbPath || settings.allowChatFileEditing !== true
          || (edit.data.privileged && (desktop || settings.allowPrivilegedChatFileEditing !== true))) return denied();
        const session = await deps.getSession(sessionID);
        const { directory, workspaceID } = session.location;
        if (env !== deps.managedEnvironment() || session.id !== sessionID || workspaceID !== undefined || !validDirectory(directory)
          || isSpaceDirectory(directory) || isSpaceDirectory(path.resolve(directory, edit.data.path))
          || (!await referenced(dbPath, sessionID, directory, edit.data.path)
            && !await isAgentFile(directory, env, edit.data.path, deps.client(directory)))
          || env !== deps.managedEnvironment()) return denied();
        if (edit.data.privileged && process.platform !== 'linux') throw new EditorError('privileged-unavailable');
        const service = services.get(env) ?? randomUUID();
        services.set(env, service);
        const binding = createHash('sha256').update(JSON.stringify([service, identity, sessionID, directory, edit.data.path])).digest('hex');
        const active = () => env === deps.managedEnvironment() && (!desktop || isDesktopLocalClientRequest(bearer, req));
        const result = edit.data.privileged
          ? await privilegedEdit(directory, edit.data, binding, active)
          : await editFile(directory, edit.data, binding, active);
        return active() ? res.json(result) : denied();
      } catch (cause) {
        const code = cause instanceof Error && 'code' in cause ? cause.code : undefined;
        if (code === 'EPERM' || code === 'EACCES' || code === 'EROFS') return denied();
        const error = cause instanceof EditorError ? cause.message : 'unavailable';
        return res.status(error === 'conflict' ? 409 : error === 'denied' ? 403 : 400).json({ error });
      }
    });
  }
}
