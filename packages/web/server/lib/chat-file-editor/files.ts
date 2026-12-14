import { createHmac, randomBytes } from 'node:crypto';
import { constants, type BigIntStats } from 'node:fs';
import { open, realpath, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { isSpaceDirectory } from '../spaces/dispatcher.js';

export class EditorError extends Error {}
export const maxBytes = 1024 * 1024;
const key = randomBytes(32);
const saving = new Set<string>();

export interface Edit {
  path: string;
  privileged: boolean;
  version?: string;
  text?: string;
  confirmedOutside?: boolean;
}

export function outsideDirectory(directory: string, target: string) {
  const relative = path.relative(directory, target);
  return relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

async function replaceFile(requested: string, target: string, current: BigIntStats, next: Buffer) {
  const temporary = path.join(path.dirname(target), `.openchamber-${randomBytes(16).toString('hex')}`);
  const staged = await open(temporary, 'wx', 0o600);
  let committed = false;
  try {
    await staged.writeFile(next);
    await staged.chown(Number(current.uid), Number(current.gid));
    await staged.chmod(Number(current.mode & 0o777n));
    await staged.sync();
    const before = await stat(target, { bigint: true });
    if (before.ino !== current.ino || before.dev !== current.dev || before.ctimeNs !== current.ctimeNs
      || await realpath(requested) !== target) throw new EditorError('conflict');
    await rename(temporary, target);
    committed = true;
    return await staged.stat({ bigint: true });
  } finally {
    await staged.close();
    if (!committed) await unlink(temporary);
  }
}

export async function editFile(directory: string, edit: Edit, binding: string) {
  const requested = path.resolve(directory, edit.path);
  const root = await realpath(directory);
  const target = await realpath(requested);
  if (edit.privileged || isSpaceDirectory(target) || isSpaceDirectory(root)
    || /[\p{Cc}\p{Cf}]/u.test(target)
    || /^\/(?:proc|sys|dev)(?:\/|$)/.test(target)) throw new EditorError('denied');
  const outside = outsideDirectory(root, target);
  const write = edit.text !== undefined;
  if (write && outside && !edit.confirmedOutside) throw new EditorError('confirmation-required');
  if (write && Buffer.byteLength(edit.text ?? '') > maxBytes) throw new EditorError('unsupported');
  const info = await stat(target, { bigint: true });
  if (Number(info.uid) !== process.geteuid?.()) throw new EditorError('denied');
  if (!info.isFile() || info.nlink !== 1n || info.size > maxBytes || !constants.O_NOFOLLOW) {
    throw new EditorError('unsupported');
  }
  const identity = `${info.dev}:${info.ino}`;
  if (saving.has(identity)) throw new EditorError('conflict');
  if (write) saving.add(identity);
  try {
    const handle = await open(target, constants.O_RDWR | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const current = await handle.stat({ bigint: true });
      if (!current.isFile() || current.nlink !== 1n || current.ino !== info.ino || current.dev !== info.dev
        || current.ctimeNs !== info.ctimeNs) throw new EditorError('conflict');
      const buffer = Buffer.alloc(Number(current.size) + 1);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      if (bytesRead !== Number(current.size)) throw new EditorError('conflict');
      const bytes = buffer.subarray(0, bytesRead);
      const original = bytes.toString('utf8');
      if (original.includes('\0') || !Buffer.from(original).equals(bytes)) throw new EditorError('unsupported');
      const version = (text: string, file: BigIntStats) => createHmac('sha256', key)
        .update(JSON.stringify([binding, root, requested, target, `${file.dev}:${file.ino}`, String(file.ctimeNs), text])).digest('hex');
      const text = edit.text ?? original;
      let after = await handle.stat({ bigint: true });
      if (after.ctimeNs !== current.ctimeNs) throw new EditorError('conflict');
      if (edit.text !== undefined) {
        if (version(original, current) !== edit.version) throw new EditorError('conflict');
        const next = Buffer.from(edit.text);
        if (next.toString() !== edit.text || next.includes(0)) throw new EditorError('unsupported');
        after = await replaceFile(requested, target, current, next);
      }
      return { path: target, text, outside, privileged: false, version: version(text, after) };
    } finally {
      await handle.close();
    }
  } finally {
    if (write) saving.delete(identity);
  }
}
