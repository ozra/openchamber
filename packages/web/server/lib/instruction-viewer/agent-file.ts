import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import type { OpenCodeClient } from '@opencode/client';
import { sensitiveInstruction } from './reader.js';

function roots(directory: string, env: NodeJS.ProcessEnv) {
  const config = env.XDG_CONFIG_HOME || path.join((process.platform === 'win32' ? env.USERPROFILE : env.HOME) || os.homedir(), '.config');
  return [path.join(directory, '.opencode'), path.join(config, 'opencode')]
    .filter(root => path.isAbsolute(root))
    .flatMap(root => ['agents', 'agent'].map(folder => path.join(root, folder)));
}

const valid = (id: string) => /^[\w@-][\w@./ -]{0,255}$/.test(id)
  && id.split('/').every(part => !!part && part !== '.' && part !== '..');

export async function agentFile(directory: string, env: NodeJS.ProcessEnv, id: string, system: string) {
  if (!valid(id) || !system.trim() || sensitiveInstruction(system)) return;
  for (const root of roots(directory, env)) {
    const file = path.join(root, `${id}.md`);
    try {
      const info = await lstat(file);
      if (!info.isFile() || info.size > 1048576 || await realpath(file) !== file) continue;
      const content = await readFile(file, 'utf8');
      const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
      if (body.trim() === system.trim() && !sensitiveInstruction(content)) return file;
    } catch {
      continue;
    }
  }
}

export async function isAgentFile(directory: string, env: NodeJS.ProcessEnv, file: string, client: Pick<OpenCodeClient, 'agent'>) {
  for (const root of roots(directory, env)) {
    if (!file.startsWith(`${root}${path.sep}`) || !file.endsWith('.md')) continue;
    const agentID = file.slice(root.length + 1, -3).split(path.sep).join('/');
    if (!valid(agentID)) continue;
    const { data } = await client.agent.get({ agentID }, { signal: AbortSignal.timeout(5000) });
    if (data.id === agentID && data.system && await agentFile(directory, env, agentID, data.system) === file) return true;
  }
  return false;
}
