import { execFile } from 'node:child_process';
import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { EditorError, maxBytes, outsideDirectory, type Edit } from './files.js';
import { isSpaceDirectory } from '../spaces/dispatcher.js';

const helper = '/usr/local/libexec/openchamber-edit-file';
const result = z.strictObject({
  path: z.string(), text: z.string().max(maxBytes), outside: z.boolean(),
  version: z.string().min(1).max(512), privileged: z.literal(true),
});

export async function privilegedEdit(directory: string, edit: Edit, binding: string, active: () => boolean) {
  const root = await realpath(directory);
  const target = path.resolve(directory, edit.path);
  if (isSpaceDirectory(root) || isSpaceDirectory(target)) throw new EditorError('denied');
  const outside = outsideDirectory(root, target);
  if (edit.text !== undefined && (!edit.confirmedPrivileged || edit.confirmedOutside !== outside)) {
    throw new EditorError('confirmation-required');
  }
  const unavailable = new EditorError('privileged-unavailable');
  for (const entry of ['/usr', '/usr/local', '/usr/local/libexec', helper]) {
    const info = await lstat(entry).catch(() => null);
    if (!info || info.uid !== 0 || (info.mode & 0o022) || (entry === helper ? !info.isFile() : !info.isDirectory())) {
      throw unavailable;
    }
  }
  const output = await new Promise<string>((resolve, reject) => {
    const child = execFile('/usr/bin/sudo', ['-n', '--', helper], {
      timeout: 5000, maxBuffer: 8 * maxBytes, cwd: '/', env: { PATH: '/usr/bin:/bin' },
    }, (error, stdout) => error ? reject(unavailable) : resolve(stdout.startsWith('?') ? stdout.slice(1) : stdout));
    child.stdin?.on('error', () => reject(unavailable));
    child.stdout?.once('data', (chunk: Buffer | string) => {
      child.stdin?.end(chunk.toString().startsWith('?') && edit.text !== undefined && active() ? 'commit\n' : '');
    });
    child.stdin?.write(`${JSON.stringify({ ...edit, protocol: 2, binding, directory: root, target, outside })}\n`);
  });
  const response: unknown = JSON.parse(output);
  const failure = z.object({ error: z.enum(['denied', 'conflict', 'unsupported', 'confirmation-required']) }).safeParse(response);
  if (failure.success) throw new EditorError(failure.data.error);
  const file = result.parse(response);
  if (file.path !== target || file.outside !== outside) throw unavailable;
  return file;
}
