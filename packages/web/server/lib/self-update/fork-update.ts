import { z } from 'zod';
import { fetchWithOutboundProxy } from '../outbound-proxy.js';
import { getCurrentVersion } from '../package-manager.js';
import { commitDigest, publication } from './fork-build.js';
import { forkBuild } from './running-build.js';

export const isForkBuild = forkBuild !== null;

const repository = 'ozra/openchamber';
const commit = z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/) });
const tip = z.object({ object: commit });
const tag = z.object({ ref: z.string(), object: commit.extend({ type: z.literal('commit') }) });
const comparison = z.object({ status: z.literal('ahead'), ahead_by: z.number().positive(), behind_by: z.literal(0) });
type ForkUpdate = {
  current: string;
  latest: string | null;
  url: string;
  status: 'behind' | 'current' | 'unknown';
  installedVersion?: string;
  latestVersion?: string;
};

async function github<T>(resource: string, signal: AbortSignal, schema: z.ZodType<T>): Promise<T> {
  const response = await fetchWithOutboundProxy(`https://api.github.com/repos/${repository}/${resource}`, {
    signal, redirect: 'error', headers: { 'User-Agent': 'openchamber-update-check' },
  });
  if (!response.ok) throw new Error(`GitHub update check failed with HTTP ${response.status}`);
  return schema.parse(await response.json());
}

type Build = NonNullable<typeof forkBuild>;

async function compare(build: Build, base: string, signal: AbortSignal): Promise<ForkUpdate> {
  const { current, published, digest } = build;
  const url = `https://github.com/${repository}`;
  const update: ForkUpdate = {
    current: published ? current : 'unknown', latest: null, status: 'unknown', url: `${url}/commits/main`,
    installedVersion: build.installedVersion ?? `${base}-dev`,
  };
  if (current === 'unknown' && !digest) return update;

  let inHistory = false;
  let checkedTags = false;
  try {
    if (published) {
      update.latest = (await github('git/ref/heads/main', signal, tip)).object.sha;
    } else {
      const history = await github('commits?sha=main&per_page=20', signal, commit.array());
      update.latest = history[0]?.sha ?? null;
      if (!update.latest) return update;
      const match = history.find(({ sha }) => digest ? commitDigest(sha) === digest : sha === current);
      inHistory = Boolean(match);
      checkedTags = !match;
      const verified = match?.sha ?? await resolveTags(build, update, signal);
      if (!verified) return update;
      update.current = verified;
      build.current = verified;
      build.published = true;
    }
    if (update.current === update.latest) {
      update.status = 'current';
    } else {
      if (!inHistory) await github(`compare/${update.current}...${update.latest}?per_page=1`, signal, comparison);
      update.status = 'behind';
      update.url = `${url}/compare/${update.current}...${update.latest}`;
    }
  } catch {
    update.status = 'unknown';
  }
  if (update.status === 'current' && update.installedVersion && !update.installedVersion.endsWith('-dev')) {
    update.latestVersion = update.installedVersion;
  } else if (update.latest && !checkedTags) {
    await resolveTags(build, update, signal);
  }
  return update;
}

async function resolveTags(build: Build, update: ForkUpdate, signal: AbortSignal) {
  const refs = await github('git/matching-refs/tags/orc', signal, z.array(z.unknown())).catch(() => []);
  let verified: string | undefined;
  for (const entry of refs) {
    const parsed = tag.safeParse(entry);
    if (!parsed.success) continue;
    const release = publication(parsed.data.ref);
    if (!release) continue;
    const { sha } = parsed.data.object;
    if (sha === update.latest) update.latestVersion = release.version;
    if (build.current === 'unknown' ? commitDigest(sha) === build.digest : sha === build.current) {
      verified = sha;
      build.installedVersion = release.version;
      update.installedVersion = release.version;
    }
  }
  return verified;
}

export async function checkForkUpdate() {
  if (!forkBuild) return null;
  const currentVersion = String(getCurrentVersion());
  const signal = AbortSignal.timeout(10_000);
  const forkUpdate = await compare(forkBuild, currentVersion, signal);
  return { available: forkUpdate.status === 'behind', currentVersion, version: currentVersion, forkUpdate };
}
