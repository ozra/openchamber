import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { checkoutStamp, commitDigest, runningBuild } from './fork-build.js';
import { loadBuildFixture } from './build.fixture.js';

const current = 'a'.repeat(40);
const latest = 'b'.repeat(40);

const { forkBuild } = await loadBuildFixture(current);
const { checkForkUpdate } = await import('./fork-update.js');
const { registerOpenChamberRoutes } = await import('./openchamber-routes.js');
const { checkForUpdates, getCurrentVersion } = await import('../package-manager.js');

afterEach(() => {
  forkBuild.current = current;
  forkBuild.published = false;
  delete forkBuild.digest;
  delete forkBuild.installedVersion;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('keeps the Vite and server revisions across pulls, including a packed checkout ref', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fork-build-'));
  const web = path.join(root, 'packages/web');
  try {
    fs.mkdirSync(path.join(root, '.git'));
    expect(runningBuild(web, false)).toBeNull();
    fs.writeFileSync(path.join(root, '.git/config'), '[remote "origin"]\n url = git@github.com:ozra/openchamber.git\n');
    fs.writeFileSync(path.join(root, '.git/HEAD'), 'ref: refs/heads/main\n');
    fs.writeFileSync(path.join(root, '.git/packed-refs'), `${current} refs/heads/main\n${current} refs/remotes/origin/main\n`);
    const published = { current, published: true };
    expect(runningBuild(web, false)).toEqual(published);
    for (const [dir, target] of [['dist', 'public'], ['build/server', 'server']]) {
      fs.mkdirSync(path.join(web, dir), { recursive: true });
      fs.writeFileSync(path.join(web, dir, 'fork-commit.txt'), checkoutStamp(root, target));
    }
    fs.writeFileSync(path.join(root, '.git/HEAD'), latest);
    const stamp = checkoutStamp(root, 'public');
    expect(stamp).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(stamp).not.toContain(latest);
    expect(checkoutStamp(root, 'server')).toBe(latest);
    fs.mkdirSync(path.join(root, '.git/refs/remotes/origin'), { recursive: true });
    fs.writeFileSync(path.join(root, '.git/refs/remotes/origin/main'), latest);
    expect(checkoutStamp(root, 'public')).toBe(`published:${latest}`);
    fs.writeFileSync(path.join(root, '.git/config'), '[remote "origin"]\n url = https://github.com/ozra/openchamber-private\n');
    expect(checkoutStamp(root, 'public')).toBe('upstream');
    expect(runningBuild(web, false)).toEqual(published);
    expect(runningBuild(web, true)).toEqual(published);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it('freezes loose and packed publication labels and uses the new base for unpublished main', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fork-tags-'));
  const web = path.join(root, 'packages/web');
  try {
    fs.mkdirSync(path.join(web, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(web, 'package.json'), '{"version":"2.11.0"}');
    fs.mkdirSync(path.join(root, '.git/refs/tags'), { recursive: true });
    fs.writeFileSync(path.join(root, '.git/config'), '[remote "origin"]\n url = https://github.com/ozra/openchamber.git\n');
    fs.writeFileSync(path.join(root, '.git/HEAD'), 'ref: refs/heads/main');
    fs.writeFileSync(path.join(root, '.git/packed-refs'), `${latest} refs/heads/main\n${current} refs/remotes/origin/main\n`);
    expect(runningBuild(web, false).installedVersion).toBe('2.11.0-dev');
    fs.appendFileSync(path.join(root, '.git/packed-refs'), `${current} refs/tags/orc1-2.10.2\n`);
    const stamp = checkoutStamp(root, 'public');
    expect(stamp).not.toContain(latest);
    fs.writeFileSync(path.join(web, 'dist/fork-commit.txt'), stamp);
    fs.writeFileSync(path.join(root, '.git/refs/tags/orc2-2.11.0'), latest);
    expect(runningBuild(web, false).installedVersion).toBe('2.11.0-orc1-dev');
    fs.unlinkSync(path.join(web, 'dist/fork-commit.txt'));
    expect(runningBuild(web, false)).toMatchObject({ installedVersion: '2.11.0-orc2', published: false });
    fs.writeFileSync(path.join(root, '.git/HEAD'), current);
    expect(runningBuild(web, false).installedVersion).toBe('2.10.2-orc1');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

const tag = (name, sha) => ({ ref: `refs/tags/${name}`, object: { type: 'commit', sha } });
const tagsUrl = 'https://api.github.com/repos/ozra/openchamber/git/matching-refs/tags/orc';

it.each(['public', 'server'])('checks a pre-push %s stamp for the first time after a large merge', async target => {
  if (target === 'public') Object.assign(forkBuild, { current: 'unknown', digest: commitDigest(current) });
  const history = Array.from({ length: 20 }, (_, i) => ({ sha: i ? i.toString(16).padStart(40, '0') : latest }));
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json(history))
    .mockResolvedValueOnce(Response.json([tag('orc1-2.10.2', current), tag('orc2-2.11.0', latest)]))
    .mockResolvedValueOnce(Response.json({ status: 'ahead', ahead_by: 150, behind_by: 0 }));
  vi.stubGlobal('fetch', fetch);
  expect(await checkForkUpdate()).toMatchObject({
    available: true, forkUpdate: { current, latest, status: 'behind', installedVersion: '2.10.2-orc1', latestVersion: '2.11.0-orc2' },
  });
  expect(JSON.stringify(fetch.mock.calls.slice(0, 2))).not.toContain(current);
  expect(JSON.stringify(fetch.mock.calls)).not.toContain(commitDigest(current).slice(7));
  expect(fetch.mock.calls[2][0]).toBe(`https://api.github.com/repos/ozra/openchamber/compare/${current}...${latest}?per_page=1`);
});

it('keeps a tagged build unknown when the public comparison rejects its ancestry', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json([{ sha: latest }]))
    .mockResolvedValueOnce(Response.json([tag('orc1-2.10.2', current)]))
    .mockResolvedValueOnce(Response.json({ status: 'diverged', ahead_by: 150, behind_by: 1 }));
  vi.stubGlobal('fetch', fetch);
  expect(await checkForkUpdate()).toMatchObject({
    available: false, forkUpdate: { current, latest, status: 'unknown', installedVersion: '2.10.2-orc1' },
  });
  expect(fetch).toHaveBeenCalledTimes(3);
});

it('recognizes a Vite build after publication and remembers it across a large merge', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fork-vite-'));
  try {
    fs.mkdirSync(path.join(root, '.git'));
    fs.writeFileSync(path.join(root, '.git/config'), '[remote "origin"]\n url = https://github.com/ozra/openchamber.git\n');
    fs.writeFileSync(path.join(root, '.git/HEAD'), current);
    fs.mkdirSync(path.join(root, 'dist'));
    fs.mkdirSync(path.join(root, 'packages/web'), { recursive: true });
    fs.writeFileSync(path.join(root, 'packages/web/package.json'), '{"version":"2.10.2"}');
    const stamp = checkoutStamp(root, 'public');
    fs.writeFileSync(path.join(root, 'dist/fork-commit.txt'), stamp);
    fs.writeFileSync(path.join(root, '.git/HEAD'), latest);
    Object.assign(forkBuild, runningBuild(root, false));
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json([{ sha: latest }]))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json([{ sha: current }]))
      .mockResolvedValueOnce(Response.json([tag('orc1-2.10.2', current)]))
      .mockResolvedValueOnce(Response.json({ object: { sha: latest } }))
      .mockResolvedValueOnce(Response.json({ status: 'ahead', ahead_by: 1200, behind_by: 0 }))
      .mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetch);
    expect(await checkForkUpdate()).toMatchObject({ available: false, forkUpdate: { current: 'unknown', status: 'unknown', installedVersion: '2.10.2-dev' } });
    expect(await checkForkUpdate()).toMatchObject({ available: false, forkUpdate: { current, status: 'current', installedVersion: '2.10.2-orc1', latestVersion: '2.10.2-orc1' } });
    expect(JSON.stringify(fetch.mock.calls)).not.toContain(current);
    expect(JSON.stringify(fetch.mock.calls)).not.toContain(stamp.split('\n')[0].slice(7));
    const result = await checkForkUpdate();
    expect(result).toMatchObject({ available: true, forkUpdate: { current, latest, status: 'behind', installedVersion: '2.10.2-orc1' } });
    expect(result.forkUpdate.latestVersion).toBeUndefined();
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it('keeps installs blocked when a fork source archive has no Git metadata', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fork-archive-'));
  try {
    expect(checkoutStamp(root, 'public')).toBe('upstream');
    expect(checkoutStamp(root, 'server')).toBe('upstream');
    fs.mkdirSync(path.join(root, 'custom-dev'));
    expect(checkoutStamp(root, 'public')).toBe('unknown');
    expect(checkoutStamp(root, 'server')).toBe('unknown');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

it.each(['web', 'desktop'])('returns a same-version notice on %s and refuses installation', async runtime => {
  const fetch = vi.fn(async url => Response.json(url === tagsUrl
    ? [tag('orc1-2.10.2', current), tag('orc2-2.11.0', latest), tag('orc3-2.12.0', 'c'.repeat(40))]
    : [{ sha: latest }, { sha: current }]));
  vi.stubGlobal('fetch', fetch);
  const app = express();
  registerOpenChamberRoutes(app, {
    path, process: { env: { OPENCHAMBER_RUNTIME: runtime } }, openchamberDataDir: os.tmpdir(),
    isHubCaller: async () => false,
  });
  const result = await request(app).get('/api/openchamber/update-check?appType=web&currentVersion=spoof&installId=private').expect(200);
  expect(result.body).toEqual({
    available: true, currentVersion: getCurrentVersion(), version: getCurrentVersion(),
    forkUpdate: { current, latest, status: 'behind', installedVersion: '2.10.2-orc1', latestVersion: '2.11.0-orc2',
      url: `https://github.com/ozra/openchamber/compare/${current}...${latest}` },
  });
  const install = await request(app).post('/api/openchamber/update-install').expect(409);
  expect(install.body.code).toBe('FORK_BUILD');
  expect(await checkForUpdates()).toMatchObject({ available: false, error: expect.stringContaining('rebuild') });
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][0]).toBe(tagsUrl);
  expect(fetch.mock.calls[0][0]).toBe('https://api.github.com/repos/ozra/openchamber/commits?sha=main&per_page=20');
});

it('checks published builds across large merges and rejects divergence', async () => {
  forkBuild.published = true;
  forkBuild.installedVersion = '2.10.2-orc1';
  const head = () => Response.json({ object: { sha: latest } });
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ object: { sha: current } }))
    .mockResolvedValueOnce(head())
    .mockResolvedValueOnce(Response.json({ status: 'ahead', ahead_by: 1200, behind_by: 0 }))
    .mockResolvedValueOnce(Response.json([tag('orc0-2.11.0', latest), tag('orc2-2.11.0-dev', latest)]))
    .mockResolvedValueOnce(head())
    .mockResolvedValueOnce(Response.json({ status: 'diverged', ahead_by: 1200, behind_by: 1 }));
  vi.stubGlobal('fetch', fetch);
  expect(await checkForkUpdate()).toMatchObject({ available: false, forkUpdate: { status: 'current' } });
  expect(fetch).toHaveBeenCalledOnce();
  expect(fetch.mock.calls[0][0]).toBe('https://api.github.com/repos/ozra/openchamber/git/ref/heads/main');
  const result = await checkForkUpdate();
  expect(result).toMatchObject({ available: true, forkUpdate: { status: 'behind', latest } });
  expect(result.forkUpdate.latestVersion).toBeUndefined();
  expect(fetch.mock.calls[2][0]).toBe(`https://api.github.com/repos/ozra/openchamber/compare/${current}...${latest}?per_page=1`);
  expect(await checkForkUpdate()).toMatchObject({ available: false, forkUpdate: { status: 'unknown' } });
});

it('never sends an unpublished commit or installation ID', async () => {
  vi.stubEnv('OPENCHAMBER_ENTERPRISE_MODE', '1');
  const fetch = vi.fn().mockResolvedValueOnce(Response.json([{ sha: latest }])).mockResolvedValueOnce(Response.json([
    tag('orc1-2.10.2', 'c'.repeat(40)), tag('orc0-2.10.2', current),
    { ref: 'refs/tags/orc2-2.10.2', object: { type: 'tag', sha: current } },
  ]));
  vi.stubGlobal('fetch', fetch);
  const result = await checkForkUpdate();
  expect(result).toMatchObject({ available: false, forkUpdate: { status: 'unknown', latest } });
  expect(result.forkUpdate.url).toBe('https://github.com/ozra/openchamber/commits/main');
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(fetch.mock.calls)).not.toContain(current);
  expect(JSON.stringify(fetch.mock.calls)).not.toContain('installId');
});

it('reports current only for a matching tip, and unknown for unavailable or malformed history', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json([{ sha: current }]))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(Response.json([{ sha: 'invalid' }]))
    .mockRejectedValueOnce(new Error('offline'));
  vi.stubGlobal('fetch', fetch);
  expect(await checkForkUpdate()).toMatchObject({ available: false, forkUpdate: { status: 'current', latest: current } });
  for (let i = 0; i < 3; i++) {
    expect(await checkForkUpdate()).toMatchObject({ available: false, forkUpdate: { status: 'unknown', latest: null } });
  }
});
