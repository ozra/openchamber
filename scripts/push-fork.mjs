import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveBunExecutable } from './lib/bun-executable.mjs';

const main = 'refs/heads/main';
const origin = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)ozra\/openchamber(?:\.git)?\/?$/i;

function cleanMain(git) {
  if (git('symbolic-ref', 'HEAD') !== main || git('status', '--porcelain', '--untracked-files=normal')) {
    throw new Error('Publish from a clean main checkout.');
  }
  if (!origin.test(git('remote', 'get-url', '--all', 'origin'))
    || !origin.test(git('remote', 'get-url', '--push', '--all', 'origin'))) {
    throw new Error('The fetch and push targets must both be ozra/openchamber.');
  }
  return git('rev-parse', '--verify', 'HEAD');
}

function publication(git, revision, base) {
  const refs = git('ls-remote', '--refs', 'origin', main, 'refs/tags/orc*');
  const previous = refs.match(/^([a-f0-9]{40})\trefs\/heads\/main$/m)?.[1];
  if (!previous) throw new Error('Could not identify origin/main.');
  if (previous === revision) throw new Error('Nothing to publish. The remote already has this revision.');
  git('merge-base', '--is-ancestor', previous, revision);
  let number = 1;
  for (const match of refs.matchAll(/\trefs\/tags\/orc([1-9]\d*)-\d+\.\d+\.\d+$/gm)) {
    number = Math.max(number, Number(match[1]) + 1);
  }
  if (!Number.isSafeInteger(number)) throw new Error('Invalid fork publication number.');
  return { previous, tag: `orc${number}-${base}`, version: `${base}-orc${number}` };
}

export function pushFork({ git, testSuite, args = [] }) {
  const skipTests = args.length === 1 && args[0] === '--skip-tests';
  if (args.length && !skipTests) throw new Error('Usage: bun run fork:push [--skip-tests]');
  const revision = cleanMain(git);
  const { version: base } = JSON.parse(git('show', `${revision}:packages/web/package.json`));
  if (!/^\d+\.\d+\.\d+$/.test(base)) throw new Error('Expected a stable upstream version.');
  const { previous, tag, version } = publication(git, revision, base);
  if (skipTests) {
    console.warn(`Skipping the full test suite for ${version} (${revision}) because --skip-tests was set.`);
  } else {
    const checkout = join(tmpdir(), `openchamber-publish-${randomUUID()}`);
    git('worktree', 'add', '--detach', checkout, revision);
    try {
      testSuite(checkout);
    } finally {
      git('worktree', 'remove', checkout);
    }
  }
  if (cleanMain(git) !== revision) throw new Error('The revision changed before publication. Run again.');
  const verified = publication(git, revision, base);
  if (verified.previous !== previous || verified.tag !== tag) throw new Error('The remote changed before publication. Run again.');
  git('push', '--atomic', '--no-follow-tags', `--force-with-lease=${main}:${previous}`,
    'origin', `${revision}:${main}`, `${revision}:refs/tags/${tag}`);
  try {
    git('tag', tag, revision);
  } catch {
    console.warn(`Published ${version}, but could not create the local ${tag} tag. Check your local tags.`);
  }
  return version;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cwd = fileURLToPath(new URL('../', import.meta.url));
  try {
    const version = pushFork({
      args: process.argv.slice(2),
      git: (...args) => execFileSync('git', ['--no-replace-objects', ...args], { cwd, encoding: 'utf8' }).trim(),
      testSuite: checkout => {
        const bun = resolveBunExecutable();
        const options = { cwd: checkout, stdio: 'inherit' };
        execFileSync(bun, ['install', '--frozen-lockfile'], options);
        execFileSync(bun, ['run', 'test'], options);
      },
    });
    console.log(`Published ${version} on ozra/openchamber main.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
