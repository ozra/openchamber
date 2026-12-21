import { z } from 'zod';
import { runtimeFetch } from '@/lib/runtime-fetch';

const fileSchema = z.object({
  path: z.string().min(1),
  text: z.string(),
  version: z.string().min(1),
  outside: z.boolean(),
  privileged: z.boolean(),
});
const failureSchema = z.object({
  error: z.enum(['denied', 'unavailable', 'conflict', 'unsupported', 'privileged-unavailable', 'confirmation-required']),
});

export type ChatFile = z.infer<typeof fileSchema> & { lineEnding: string };
export type FileFailure = z.infer<typeof failureSchema> | { error: 'signIn' };

type Request =
  | { action: 'open'; privileged: boolean; signal: AbortSignal }
  | { action: 'save'; file: ChatFile; draft: string; confirmed: boolean };

export async function fileRequest(sessionID: string, path: string, request: Request): Promise<ChatFile | FileFailure> {
  const privileged = request.action === 'open' ? request.privileged : request.file.privileged;
  const body = { path, privileged };
  if (request.action === 'save' && (request.file.outside || privileged) !== request.confirmed) {
    return { error: 'confirmation-required' };
  }
  try {
    const response = await runtimeFetch(`/api/chat-file-editor/${encodeURIComponent(sessionID)}/${request.action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: request.action === 'open' ? request.signal : undefined,
      body: JSON.stringify(request.action === 'open' ? body : {
        ...body,
        version: request.file.version,
        text: request.file.lineEnding === '\n' ? request.draft : request.draft.replaceAll('\n', request.file.lineEnding),
        confirmedOutside: request.file.outside && request.confirmed,
        confirmedPrivileged: privileged ? request.confirmed : undefined,
      }),
    });
    if (response.status === 401) return { error: 'signIn' };
    const payload: unknown = await response.json();
    if (!response.ok) return failureSchema.parse(payload);
    const file = fileSchema.parse(payload);
    if (file.privileged !== privileged) return { error: 'unavailable' };
    if (request.action === 'save' && file.path !== request.file.path) return { error: 'conflict' };
    const lineEnding = file.text.match(/\r\n?|\n/)?.[0] ?? '\n';
    return { ...file, text: file.text.replace(/\r\n?/g, '\n'), lineEnding };
  } catch {
    return { error: 'unavailable' };
  }
}
