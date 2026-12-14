import { execFile } from 'node:child_process';
import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { EditorError, maxBytes, outsideDirectory, type Edit } from './files.js';

const helper = '/usr/local/libexec/openchamber-edit-file';
const result = z.strictObject({
  path: z.string(), text: z.string().max(maxBytes), outside: z.boolean(),
  version: z.string().min(1).max(512), privileged: z.literal(true),
});

export async function privilegedEdit(directory: string, edit: Edit, binding: string) {
  const unavailable = new EditorError('privileged-unavailable');
  for (const entry of ['/usr', '/usr/local', '/usr/local/libexec', helper]) {
    const info = await lstat(entry).catch(() => null);
    if (!info || info.uid !== 0 || (info.mode & 0o022) || (entry === helper ? !info.isFile() : !info.isDirectory())) {
      throw unavailable;
    }
  }
  const root = await realpath(directory);
  const target = await realpath(path.resolve(directory, edit.path));
  const outside = outsideDirectory(root, target);
  if (outside && edit.text !== undefined && !edit.confirmedOutside) throw new EditorError('confirmation-required');
  const output = await new Promise<string>((resolve, reject) => {
    const child = execFile('/usr/bin/sudo', ['-n', '--', helper], {
      timeout: 5000, maxBuffer: 8 * maxBytes, cwd: '/', env: { PATH: '/usr/bin:/bin' },
    }, (error, stdout) => error ? reject(unavailable) : resolve(stdout));
    child.stdin?.on('error', () => reject(unavailable));
    child.stdin?.end(JSON.stringify({ ...edit, binding, directory: root, target, outside }));
  });
  const response: unknown = JSON.parse(output);
  const failure = z.object({ error: z.enum(['denied', 'conflict', 'unsupported', 'confirmation-required']) }).safeParse(response);
  if (failure.success) throw new EditorError(failure.data.error);
  const file = result.parse(response);
  if (file.path !== target || file.outside !== outside) throw unavailable;
  return file;
}
