import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { open, unlink } from 'node:fs/promises';
import { isAbsolute } from 'node:path';

export const DICTATION_HISTORY_LIMIT = 50;

export async function replayDirectory(path: string) {
  if (process.platform !== 'linux' || !isAbsolute(path)) throw new Error('Invalid replay directory');
  const flags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
  let dir = await open('/', flags);
  try {
    for (const part of path.split('/').filter(Boolean)) {
      if (part === '.' || part === '..') throw new Error('Invalid replay directory');
      const parent = dir;
      dir = await open(`/proc/self/fd/${parent.fd}/${part}`, flags);
      await parent.close();
    }
    const stat = await dir.stat();
    if (stat.uid !== process.getuid?.() || (stat.mode & 0o777) !== 0o700) throw new Error('Unsafe replay directory');
    await new Promise<void>((resolve, reject) => {
      const lock = spawn('/usr/bin/flock', ['-w', '5', '3'], {
        stdio: ['ignore', 'ignore', 'ignore', dir.fd], env: {},
      });
      lock.on('error', reject);
      lock.on('exit', code => code === 0 ? resolve() : reject(new Error('Replay lock failed')));
    });
    await unlink(`/proc/self/fd/${dir.fd}/.och-replay.tmp`).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
    return dir;
  } catch (error) {
    await dir.close();
    throw error;
  }
}
