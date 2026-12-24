import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

function read(file: string) {
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    return '';
  }
}

export function publication(ref: string) {
  const match = /^refs\/tags\/(orc[1-9]\d*)-(\d+\.\d+\.\d+)$/.exec(ref);
  return match ? { number: match[1], version: `${match[2]}-${match[1]}` } : undefined;
}

function looseTags(directory: string) {
  try {
    return fs.readdirSync(directory).filter(name => name.startsWith('orc'));
  } catch {
    return [];
  }
}

function checkoutRefs(common: string) {
  const refs = new Map<string, string>();
  for (const line of read(path.join(common, 'packed-refs')).split(/\r?\n/)) {
    const [sha, ref] = line.split(' ');
    if (ref && sha) refs.set(ref, sha);
  }
  const resolve = (ref: string) => {
    const loose = path.join(common, ref);
    return fs.existsSync(loose) ? read(loose) : refs.get(ref);
  };
  const tags = path.join(common, 'refs/tags');
  for (const name of looseTags(tags)) {
    refs.set(`refs/tags/${name}`, read(path.join(tags, name)));
  }
  const publications = new Map<string, NonNullable<ReturnType<typeof publication>>>();
  for (const [ref, sha] of refs) {
    const tag = publication(ref);
    if (tag && /^[a-f0-9]{40}$/.test(sha)) publications.set(sha, tag);
  }
  return { resolve, publications };
}

const manifest = z.object({ version: z.string().regex(/^\d+\.\d+\.\d+$/) });

function developmentVersion(root: string, previous?: string) {
  try {
    const pkg = manifest.parse(JSON.parse(read(path.join(root, 'packages/web/package.json'))));
    return `${pkg.version}${previous ? `-${previous}` : ''}-dev`;
  } catch {
    return undefined;
  }
}

export function commitDigest(commit: string) {
  return `sha256:${createHash('sha256').update(commit).digest('hex')}`;
}

export function checkoutStamp(root: string, target: 'public' | 'server'): string {
  const dotGit = path.join(root, '.git');
  const pointer = read(dotGit).match(/^gitdir: (.+)$/)?.[1];
  const gitDir = pointer ? path.resolve(root, pointer) : dotGit;
  const common = path.resolve(gitDir, read(path.join(gitDir, 'commondir')));
  const config = read(path.join(common, 'config'));
  const origin = config.split(/^\s*\[/m).find(section => /^remote "origin"\]/i.test(section));
  if (!origin?.match(/^\s*url\s*=\s*(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)ozra\/openchamber(?:\.git)?\/?\s*$/im)) {
    return fs.statSync(path.join(root, 'custom-dev'), { throwIfNoEntry: false })?.isDirectory() ? 'unknown' : 'upstream';
  }

  const head = read(path.join(gitDir, 'HEAD'));
  const ref = head.match(/^ref: (refs\/heads\/[\w./-]+)$/)?.[1];
  const { resolve, publications } = checkoutRefs(common);
  const commit = ref && !ref.includes('..') ? resolve(ref) : head;
  if (!commit || !/^[a-f0-9]{40}$/.test(commit)) return 'unknown';
  const main = resolve('refs/remotes/origin/main');
  const identity = main === commit ? `published:${commit}` : target === 'server' ? commit : commitDigest(commit);
  const previous = ref === 'refs/heads/main' && main ? publications.get(main)?.number : undefined;
  const version = publications.get(commit)?.version ?? developmentVersion(root, previous);
  return version ? `${identity}\n${version}` : identity;
}

export function runningBuild(webRoot: string, compiled: boolean) {
  const stamp = path.join(webRoot, compiled ? 'build/server' : 'dist', 'fork-commit.txt');
  const raw = fs.existsSync(stamp) ? read(stamp) : compiled ? 'unknown' : checkoutStamp(path.resolve(webRoot, '../..'), 'server');
  const [value = '', label] = raw.split(/\r?\n/);
  const installedVersion = label && /^\d+\.\d+\.\d+-(?:orc[1-9]\d*(?:-dev)?|dev)$/.test(label) ? label : undefined;
  if (value === 'upstream') return null;
  if (/^sha256:[a-f0-9]{64}$/.test(value)) return { current: 'unknown', published: false, digest: value, installedVersion };
  const match = /^(published:)?([a-f0-9]{40})$/.exec(value);
  return { current: match?.[2] ?? 'unknown', published: Boolean(match?.[1]), installedVersion };
}
