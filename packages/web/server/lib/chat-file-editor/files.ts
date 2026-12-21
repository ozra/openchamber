import { createHmac, randomBytes } from 'node:crypto';
import { constants, type BigIntStats } from 'node:fs';
import { lstat, open, realpath, rename, unlink, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { isSpaceDirectory } from '../spaces/dispatcher.js';
import { validDirectory, validEditorPath } from './paths.js';

export class EditorError extends Error {}
export const maxBytes = 1024 * 1024;
const key = randomBytes(32);
const saving = new Set<string>();
const windows = process.platform === 'win32';

export interface Edit {
  path: string;
  privileged: boolean;
  version?: string;
  text?: string;
  confirmedOutside?: boolean;
  confirmedPrivileged?: boolean;
}

export function outsideDirectory(directory: string, target: string) {
  if (windows) return target !== directory && !target.startsWith(path.join(directory, path.sep));
  const relative = path.relative(directory, target);
  return relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
}

async function checkedPath(absolute: string) {
  if (!windows) return realpath(absolute);
  const root = path.parse(absolute).root;
  let entry = root;
  for (const part of absolute.slice(root.length).split(path.sep)) {
    entry = path.join(entry, part);
    if ((await lstat(entry)).isSymbolicLink()) throw new EditorError('denied');
  }
  const canonical = await realpath(absolute);
  if (!validDirectory(canonical) || canonical.slice(1) !== absolute.slice(1)
    || canonical[0]?.toUpperCase() !== absolute[0]?.toUpperCase()) throw new EditorError('denied');
  return canonical;
}

function sameIdentity(before: BigIntStats, after: BigIntStats) {
  return after.isFile() && after.nlink === 1n && before.ino === after.ino && before.dev === after.dev;
}

function sameFile(before: BigIntStats, after: BigIntStats) {
  return sameIdentity(before, after) && before.size === after.size;
}

function unchanged(before: BigIntStats, after: BigIntStats) {
  return sameFile(before, after) && before.ctimeNs === after.ctimeNs && before.mtimeNs === after.mtimeNs;
}

async function readBytes(handle: FileHandle, size: number) {
  const buffer = Buffer.alloc(size + 1);
  const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
  if (bytesRead !== size) throw new EditorError('conflict');
  return buffer.subarray(0, bytesRead);
}

async function overwrite(handle: FileHandle, previous: Buffer, bytes: Buffer) {
  let offset = 0;
  while (offset < bytes.length) {
    const { bytesWritten } = await handle.write(bytes, offset, bytes.length - offset, offset);
    if (!bytesWritten) throw new EditorError('unavailable');
    offset += bytesWritten;
    if (offset < bytes.length || offset < previous.length) {
      const partial = await readBytes(handle, Math.max(offset, previous.length));
      if (!partial.subarray(0, offset).equals(bytes.subarray(0, offset))
        || !partial.subarray(offset).equals(previous.subarray(offset))) throw new EditorError('conflict');
    }
  }
  if (bytes.length < previous.length) await handle.truncate(bytes.length);
}

function interruptedWrite(bytes: Buffer, original: Buffer, next: Buffer) {
  if (bytes.equals(next)) return true;
  if (bytes.length < original.length || bytes.length > Math.max(original.length, next.length)) return false;
  let prefix = 0;
  while (prefix < bytes.length && bytes[prefix] === next[prefix]) prefix++;
  return bytes.subarray(prefix).equals(original.subarray(prefix));
}

export async function saveWindowsFile(handle: FileHandle, target: string, current: BigIntStats,
  original: Buffer, next: Buffer, active: () => boolean) {
  if (await checkedPath(target) !== target || !unchanged(current, await lstat(target, { bigint: true }))
    || !(await readBytes(handle, original.length)).equals(original)
    || !unchanged(current, await handle.stat({ bigint: true })) || !active()) throw new EditorError('conflict');
  let written = false;
  try {
    await overwrite(handle, original, next);
    written = true;
    await handle.sync();
    if (!active() || await checkedPath(target) !== target
      || !sameIdentity(current, await lstat(target, { bigint: true }))) throw new EditorError('conflict');
  } catch (failure) {
    if (!written && failure instanceof EditorError && failure.message === 'conflict') throw failure;
    const info = await handle.stat({ bigint: true });
    if (!sameIdentity(current, info) || info.size > maxBytes) throw new EditorError('conflict');
    const bytes = await readBytes(handle, Number(info.size));
    const ours = written ? bytes.equals(next) : interruptedWrite(bytes, original, next);
    if (!ours || !unchanged(info, await handle.stat({ bigint: true }))) {
      throw new EditorError('conflict');
    }
    if (!bytes.equals(original)) {
      await overwrite(handle, bytes, original);
      await handle.sync();
      if (!(await readBytes(handle, original.length)).equals(original)) throw new EditorError('conflict');
    }
    throw failure;
  }
  await handle.close();
  const saved = await open(target, 'r');
  try {
    const info = await saved.stat({ bigint: true });
    if (!sameIdentity(current, info) || !(await readBytes(saved, next.length)).equals(next)
      || await checkedPath(target) !== target || !unchanged(info, await lstat(target, { bigint: true }))) {
      throw new EditorError('conflict');
    }
    return info;
  } finally {
    await saved.close();
  }
}

async function replaceFile(requested: string, target: string, current: BigIntStats, next: Buffer, active: () => boolean) {
  const temporary = path.join(path.dirname(target), `.openchamber-${randomBytes(16).toString('hex')}`);
  const staged = await open(temporary, 'wx', 0o600);
  let committed = false;
  try {
    await staged.writeFile(next);
    await staged.chown(Number(current.uid), Number(current.gid));
    await staged.chmod(Number(current.mode & 0o777n));
    await staged.sync();
    const stagedInfo = await staged.stat({ bigint: true });
    if (await checkedPath(requested) !== target || !sameFile(stagedInfo, await lstat(temporary, { bigint: true }))
      || !unchanged(current, await lstat(target, { bigint: true })) || !active()) throw new EditorError('conflict');
    await rename(temporary, target);
    committed = true;
    return await staged.stat({ bigint: true });
  } finally {
    await staged.close();
    if (!committed) await unlink(temporary);
  }
}

export async function editFile(directory: string, edit: Edit, binding: string, active: () => boolean) {
  if (!validDirectory(directory) || !validEditorPath(edit.path)) throw new EditorError('denied');
  const requested = path.resolve(directory, edit.path);
  const root = await checkedPath(path.resolve(directory));
  const target = await checkedPath(requested);
  if (edit.privileged || isSpaceDirectory(target) || isSpaceDirectory(root)
    || /[\p{Cc}\p{Cf}]/u.test(target)
    || /^\/(?:proc|sys|dev)(?:\/|$)/.test(target)) throw new EditorError('denied');
  const outside = outsideDirectory(root, target);
  const write = edit.text !== undefined;
  if (write && outside && !edit.confirmedOutside) throw new EditorError('confirmation-required');
  if (write && Buffer.byteLength(edit.text ?? '') > maxBytes) throw new EditorError('unsupported');
  const info = await lstat(target, { bigint: true });
  if (!windows && Number(info.uid) !== process.geteuid?.()) throw new EditorError('denied');
  if (!info.isFile() || info.nlink !== 1n || info.size > maxBytes || (windows ? !info.ino : !constants.O_NOFOLLOW)) {
    throw new EditorError('unsupported');
  }
  const identity = `${info.dev}:${info.ino}`;
  if (saving.has(identity)) throw new EditorError('conflict');
  if (write) saving.add(identity);
  try {
    const handle = await open(target, windows ? 'r+' : constants.O_RDWR | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const current = await handle.stat({ bigint: true });
      if (!unchanged(info, current) || (windows && await checkedPath(requested) !== target)) throw new EditorError('conflict');
      const bytes = await readBytes(handle, Number(current.size));
      const original = bytes.toString('utf8');
      if (original.includes('\0') || !Buffer.from(original).equals(bytes)) throw new EditorError('unsupported');
      const version = (text: string, file: BigIntStats) => createHmac('sha256', key)
        .update(JSON.stringify([binding, root, requested, target, `${file.dev}:${file.ino}`, String(file.ctimeNs), String(file.mtimeNs), text])).digest('hex');
      const text = edit.text ?? original;
      let after = await handle.stat({ bigint: true });
      if (!unchanged(current, after) || !active()) throw new EditorError('conflict');
      if (edit.text !== undefined) {
        if (version(original, current) !== edit.version) throw new EditorError('conflict');
        const next = Buffer.from(edit.text);
        if (next.toString() !== edit.text || next.includes(0)) throw new EditorError('unsupported');
        after = windows
          ? await saveWindowsFile(handle, target, current, bytes, next, active)
          : await replaceFile(requested, target, current, next, active);
      }
      return { path: target, text, outside, privileged: false, version: version(text, after) };
    } finally {
      await handle.close();
    }
  } finally {
    if (write) saving.delete(identity);
  }
}
