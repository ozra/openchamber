import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { isString } from '../shared/object-guards.js';
import type { Router } from '../shared/http-contracts.js';
import { getBearerTokenFromRequest, type createUiAuth, type UiAuthOptions } from '../ui-auth/ui-auth.js';
import type { createTunnelAuth } from '../tunnels/tunnel-auth.js';
import { isSpaceDirectory, isSpaceRequest } from '../spaces/dispatcher.js';
import type { readInstructionBaseline } from './reader.js';
import type { OpenCodeClient } from '@opencode/client';

const unavailable = { status: 'unavailable', rows: [], orderKnown: false };
export class SessionDatabaseUnavailable extends Error {}
const baseline = z.object({
  boundaries: z.object({ first: z.string(), compactions: z.array(z.string()), active: z.string().nullable() }).optional(),
  status: z.enum(['ok', 'partial', 'unsupported', 'unavailable', 'missing']),
  rows: z.array(z.object({
    id: z.string(), label: z.string(), text: z.string(), path: z.string().optional(), protected: z.literal(true).optional(),
  }).transform(row => row.protected ? { id: row.id, label: 'Protected', text: '', protected: true } : row)),
  orderKnown: z.boolean(),
});

interface Dependencies {
  client: (directory: string) => Pick<OpenCodeClient, 'server' | 'agent' | 'model'>;
  uiAuth: Pick<ReturnType<typeof createUiAuth>, 'enabled' | 'resolveAuthContext'>;
  clientAuth: UiAuthOptions['clientAuthController'];
  tunnelAuth: Pick<ReturnType<typeof createTunnelAuth>, 'classifyRequestScope' | 'getTunnelSessionFromRequest'>;
  enabled: () => Promise<boolean>;
  managedEnvironment: () => NodeJS.ProcessEnv | null;
  getSession: (sessionID: string, needsRecords?: boolean) => Promise<{ id: string; location: { directory: string; workspaceID?: string | undefined } }>;
  readInstructionBaseline: typeof readInstructionBaseline;
}

export const databasePath = (env: NodeJS.ProcessEnv) => {
  const filename = env.OPENCODE_DB ?? 'opencode.db';
  if (!filename || filename === ':memory:') return null;
  if (path.isAbsolute(filename)) return filename;
  const data = env.XDG_DATA_HOME || path.join((process.platform === 'win32' ? env.USERPROFILE : env.HOME) || os.homedir(), '.local', 'share');
  return path.isAbsolute(data) ? path.resolve(data, 'opencode', filename) : null;
};

export function registerInstructionViewerRoutes(app: Pick<Router, 'get'>, deps: Dependencies) {
  app.get('/api/instruction-viewer/:sessionID', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    let reason: 'database' | 'session' | undefined;
    try {
      const scope = deps.tunnelAuth.classifyRequestScope(req);
      if (scope === 'tunnel' || scope === 'unknown-public') {
        if (!deps.tunnelAuth.getTunnelSessionFromRequest(req)) return res.status(401).json(unavailable);
      } else if (deps.uiAuth.enabled) {
        const auth = await deps.uiAuth.resolveAuthContext(req, res, { allowUrlToken: false });
        if (!auth) return res.status(401).json(unavailable);
      } else {
        const token = getBearerTokenFromRequest(req);
        if (!token || !(await deps.clientAuth?.authenticateBearerToken?.(token, req))?.ok) return res.status(401).json(unavailable);
      }
      const { sessionID } = req.params;
      if (!sessionID || !/^ses_[A-Za-z0-9_-]{1,128}$/.test(sessionID)) return res.status(400).json(unavailable);
      if (isSpaceRequest(req) || !(await deps.enabled())) return res.status(403).json(unavailable);
      const env = deps.managedEnvironment();
      const dbPath = env && databasePath(env);
      if (!env) return res.json({ ...unavailable, reason: 'service' });
      if (!dbPath && req.query.agent === undefined) return res.json({ ...unavailable, reason: 'database' });
      reason = 'session';
      const session = await deps.getSession(sessionID, req.query.agent === undefined);
      const { directory, workspaceID } = session.location;
      if (session.id !== sessionID || workspaceID !== undefined || !path.isAbsolute(directory) || isSpaceDirectory(directory)) {
        return res.status(403).json(unavailable);
      }
      if (env !== deps.managedEnvironment()) return res.json(unavailable);
      if (req.query.agent !== undefined) {
        const { reconstruct } = await import('./reconstruct.js');
        if (env !== deps.managedEnvironment()) return res.json(unavailable);
        const prompt = await reconstruct(deps.client(directory), req.query);
        if (prompt.source === 'agent' && prompt.text && isString(req.query.agent)) {
          const { agentFile } = await import('./agent-file.js');
          const file = await agentFile(directory, env, req.query.agent, prompt.text);
          if (file && env === deps.managedEnvironment()) return res.json({ ...prompt, path: file });
        }
        return res.json(env === deps.managedEnvironment() ? prompt : unavailable);
      }
      if (!dbPath) return res.json({ ...unavailable, reason: 'database' });
      reason = 'database';
      const result = baseline.parse(await deps.readInstructionBaseline({ sessionID, dbPath }));
      if (result.status === 'unavailable' && !result.boundaries) return res.json({ ...unavailable, reason });
      return res.json(env === deps.managedEnvironment() ? result : unavailable);
    } catch (error) {
      return res.json({ ...unavailable, reason: error instanceof SessionDatabaseUnavailable ? 'database' : reason });
    }
  });
}
