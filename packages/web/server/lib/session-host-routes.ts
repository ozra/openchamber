import type { OpenCodeClient } from '@opencode/client';
import { registerChatFileEditorRoutes } from './chat-file-editor/routes.js';
import { databasePath, registerInstructionViewerRoutes, SessionDatabaseUnavailable } from './instruction-viewer/routes.js';
import { isLoopbackBindHost } from './security/bind-host.js';
import type { createNotificationEmitterRuntime } from './notifications/emitter-runtime.js';
import type { SessionProjectDependencies } from './projects/contracts.js';
import { registerSessionProjectRoutes } from './projects/session-directory.js';
import type { ScheduledTaskEventClient } from './scheduled-tasks/routes.js';
import type { Application } from './shared/http-contracts.js';

type SessionHost = Pick<Parameters<typeof registerInstructionViewerRoutes>[1],
  'uiAuth' | 'clientAuth' | 'tunnelAuth' | 'managedEnvironment'> &
  Pick<SessionProjectDependencies, 'validateDirectoryPath' | 'openCodeTrust' | 'registerSessionProject'> & {
    client: (directory?: string) => OpenCodeClient;
    sharedOrigin: () => string | null;
    settings: () => Promise<{
      showInstructionHistory?: boolean;
      allowChatFileEditing?: boolean;
      allowPrivilegedChatFileEditing?: boolean;
    }>;
    clients: Set<ScheduledTaskEventClient>;
    writeSseEvent: ReturnType<typeof createNotificationEmitterRuntime>['writeSseEvent'];
  };

export function registerSessionHostRoutes(app: Application, host: SessionHost) {
  const { client, uiAuth, tunnelAuth, settings } = host;
  let shared: { origin: string; env: NodeJS.ProcessEnv } | undefined;
  function localEnvironment() {
    const origin = host.sharedOrigin();
    if (!origin) {
      shared = undefined;
      return host.managedEnvironment();
    }
    if (!isLoopbackBindHost(new URL(origin).hostname)) return null;
    if (shared?.origin !== origin) {
      const { OPENCODE_DB, XDG_DATA_HOME, XDG_CONFIG_HOME } = process.env;
      shared = { origin, env: { OPENCODE_DB, XDG_DATA_HOME, XDG_CONFIG_HOME } };
    }
    return shared.env;
  }
  const viewer = {
    client, uiAuth, tunnelAuth, managedEnvironment: localEnvironment,
    async getSession(sessionID: string, needsRecords = true) {
      const service = shared;
      const signal = AbortSignal.timeout(5000);
      const read = () => client().session.get({ sessionID }, { signal });
      let session = await read();
      if (!service || !needsRecords || session.id !== sessionID) return session;
      const dbPath = databasePath(service.env);
      if (!dbPath || service.env !== localEnvironment()) throw new Error('Shared service changed');
      try {
        const { sharedSessionState } = await import('./instruction-viewer/reader.js');
        const state = sharedSessionState(dbPath, session);
        if (state === 'current') return session;
        if (state === 'advanced' && service.env === localEnvironment()) {
          session = await read();
          if (session.id === sessionID && sharedSessionState(dbPath, session) === 'current') return session;
        }
      } catch (cause) {
        throw new SessionDatabaseUnavailable('Cannot verify shared database', { cause });
      }
      throw new SessionDatabaseUnavailable('Shared session unavailable');
    },
  };
  registerChatFileEditorRoutes(app, { ...viewer, settings });
  registerInstructionViewerRoutes(app, {
    ...viewer,
    clientAuth: host.clientAuth,
    enabled: async () => (await settings()).showInstructionHistory === true,
    readInstructionBaseline: async (options) => {
      const { readInstructionBaseline } = await import('./instruction-viewer/reader.js');
      return readInstructionBaseline(options);
    },
  });
  registerSessionProjectRoutes(app, {
    validateDirectoryPath: host.validateDirectoryPath,
    openCodeTrust: host.openCodeTrust,
    registerSessionProject: host.registerSessionProject,
    resolveSessionDirectory: async (sessionID) => (await client().session.get({ sessionID })).location.directory,
    moveSession: (sessionID, directory) => client().session.move({ sessionID, directory }),
    emitWorktreeChanged: ({ directories, at }) => {
      for (const connection of host.clients) {
        try {
          host.writeSseEvent(connection, { type: 'openchamber:worktree-changed', properties: { directories, at } });
        } catch {
          host.clients.delete(connection);
        }
      }
    },
  });
}
