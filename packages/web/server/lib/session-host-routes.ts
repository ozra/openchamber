import type { OpenCodeClient } from '@opencode/client';
import { registerChatFileEditorRoutes } from './chat-file-editor/routes.js';
import { registerInstructionViewerRoutes } from './instruction-viewer/routes.js';
import type { createNotificationEmitterRuntime } from './notifications/emitter-runtime.js';
import type { SessionProjectDependencies } from './projects/contracts.js';
import { registerSessionProjectRoutes } from './projects/session-directory.js';
import type { ScheduledTaskEventClient } from './scheduled-tasks/routes.js';
import type { Application } from './shared/http-contracts.js';

type SessionHost = Pick<Parameters<typeof registerInstructionViewerRoutes>[1],
  'uiAuth' | 'clientAuth' | 'tunnelAuth' | 'managedEnvironment'> &
  Pick<SessionProjectDependencies, 'validateDirectoryPath' | 'openCodeTrust' | 'registerSessionProject'> & {
    client: (directory?: string) => OpenCodeClient;
    settings: () => Promise<{
      showInstructionHistory?: boolean;
      allowChatFileEditing?: boolean;
      allowPrivilegedChatFileEditing?: boolean;
    }>;
    clients: Set<ScheduledTaskEventClient>;
    writeSseEvent: ReturnType<typeof createNotificationEmitterRuntime>['writeSseEvent'];
  };

export function registerSessionHostRoutes(app: Application, host: SessionHost) {
  const { client, uiAuth, tunnelAuth, managedEnvironment, settings } = host;
  const viewer = {
    client, uiAuth, tunnelAuth, managedEnvironment,
    getSession: (sessionID: string) => client().session.get({ sessionID }, { signal: AbortSignal.timeout(5000) }),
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
