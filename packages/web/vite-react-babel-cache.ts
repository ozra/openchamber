import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import type { Plugin, PluginOption, Rollup } from 'vite';
import { z } from 'zod';

const require = createRequire(import.meta.url);
const ROOT_PLACEHOLDER = '@@openchamber-checkout-root@@';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const manifestSchema = z.object({ name: z.string().optional(), version: z.string().optional() });
const compiledSchema = z.object({ code: z.string(), map: z.unknown() });
const entrySchema = z.union([z.object({ skipped: z.literal(true) }), compiledSchema]);
type Entry = z.infer<typeof entrySchema>;

const versionOf = (from: NodeRequire, name: string): { version: string; resolve: NodeRequire } | null => {
  try {
    let directory = path.dirname(from.resolve(name));
    while (directory !== path.dirname(directory)) {
      const manifestPath = path.join(directory, 'package.json');
      if (fs.existsSync(manifestPath)) {
        const manifest = manifestSchema.safeParse(JSON.parse(fs.readFileSync(manifestPath, 'utf8')));
        if (manifest.success && manifest.data.name === name && manifest.data.version) {
          return { version: manifest.data.version, resolve: createRequire(manifestPath) };
        }
      }
      directory = path.dirname(directory);
    }
  } catch {
    // Not installed where `from` looks.
  }
  return null;
};

const toolVersions = (): string | null => {
  const pluginReact = versionOf(require, '@vitejs/plugin-react');
  if (!pluginReact) return null;
  const babel = versionOf(pluginReact.resolve, '@babel/core');
  const refresh = versionOf(pluginReact.resolve, 'react-refresh');
  const compiler = versionOf(require, 'babel-plugin-react-compiler');
  if (!babel || !refresh || !compiler) return null;
  return [pluginReact.version, babel.version, refresh.version, compiler.version].join(':');
};

const pruneOld = (directory: string, budget = Infinity) => {
  let names: string[];
  try {
    names = fs.readdirSync(directory);
  } catch {
    return;
  }
  const cutoff = Date.now() - MAX_AGE_MS;
  const entries = [];
  for (const name of names) {
    const file = path.join(directory, name);
    try {
      const { mtimeMs, size } = fs.statSync(file);
      if (mtimeMs < cutoff) fs.rmSync(file, { force: true });
      else if (Number.isFinite(budget)) entries.push({ file, mtimeMs, size });
    } catch {
      // Another dev server removed it first.
    }
  }
  for (const entry of entries.sort((a, b) => b.mtimeMs - a.mtimeMs)) {
    budget -= entry.size;
    if (budget < 0) {
      try { fs.rmSync(entry.file, { force: true }); } catch { continue; }
    }
  }
};

const checksum = (key: string, text: string) => createHash('sha256').update(key).update(text).digest('hex');

const readEntry = (file: string, key?: string) => {
  try {
    const stored = fs.readFileSync(file, 'utf8');
    const text = key ? stored.slice(65) : stored;
    if (key && stored.slice(0, 64) !== checksum(key, text)) return null;
    const entry = entrySchema.safeParse(JSON.parse(text));
    return entry.success ? entry.data : null;
  } catch {
    return null;
  }
};

const writeEntry = (directory: string, file: string, value: Entry, key?: string) => {
  try {
    fs.mkdirSync(directory, { recursive: true });
    const temporary = `${file}.${process.pid}.tmp`;
    const text = JSON.stringify(value);
    fs.writeFileSync(temporary, key ? `${checksum(key, text)}\n${text}` : text);
    fs.renameSync(temporary, file);
  } catch {
    // The cache is a speed-up; a failed write only costs the next start.
  }
};

export function cacheReactBabel(plugins: PluginOption[], { directory, root, setup }: { directory: string; root: string; setup: unknown }): PluginOption[] {
  const rootPrefix = `${root}${path.sep}`;
  const placeholderPrefix = `${ROOT_PLACEHOLDER}${path.sep}`;
  const toStored = (text: string) => text.split(rootPrefix).join(placeholderPrefix);
  const fromStored = (text: string) => text.split(placeholderPrefix).join(rootPrefix);
  const babelPlugin = plugins.flat().find((plugin) => plugin && 'name' in plugin && plugin.name === 'vite:react-babel');
  const transform = babelPlugin && 'name' in babelPlugin ? babelPlugin.transform : undefined;
  if (!transform || !('handler' in transform)) return plugins;
  const original = transform.handler;
  let salt: string | null = null;
  let build = false;

  const cached: typeof original = async function cachedTransform(code, id, options) {
    if (salt === null || code.includes(root) || code.includes(ROOT_PLACEHOLDER)) return original.call(this, code, id, options);
    const key = createHash('sha256').update(salt).update('\0').update(toStored(id)).update('\0').update(String(options?.ssr === true)).update('\0').update(code).digest('hex');
    const file = path.join(directory, `${key}.json`);
    const integrityKey = build ? key : undefined;
    const hit = readEntry(file, integrityKey);
    if (hit) {
      const now = new Date();
      fs.utimes(file, now, now, () => {});
      if ('skipped' in hit) return undefined;
      const map = hit.map === null ? null : JSON.parse(fromStored(JSON.stringify(hit.map)));
      // SAFETY: entries are written below from plugin-react's own result, whose map is Babel's source map.
      return { code: fromStored(hit.code), map: map as Rollup.SourceMapInput };
    }
    const result = await original.call(this, code, id, options);
    if (result === undefined || result === null) {
      writeEntry(directory, file, { skipped: true }, integrityKey);
    } else {
      const compiled = compiledSchema.safeParse(result);
      if (compiled.success) {
        const map = build ? null : compiled.data.map ?? null;
        writeEntry(directory, file, { code: toStored(compiled.data.code), map: map === null ? null : JSON.parse(toStored(JSON.stringify(map))) }, integrityKey);
        if (build) return { code: compiled.data.code, map: null };
      }
    }
    return result;
  };
  transform.handler = cached;

  const enable: Plugin = {
    name: 'openchamber:react-babel-cache',
    buildEnd() {
      if (build && salt) pruneOld(directory, 256 * 1024 * 1024);
    },
    configResolved(config) {
      build = config.command === 'build';
      let toolchain;
      if (build) {
        if (!config.isProduction || config.build.sourcemap || config.build.watch || config.mode !== 'production') return;
        directory += '-build';
        try {
          toolchain = createHash('sha256').update(fs.readFileSync(path.join(root, 'bun.lock'))).digest('hex');
        } catch {
          return;
        }
      }
      const versions = toolVersions();
      if (!versions) return;
      salt = JSON.stringify({ toolchain, setup, versions, root: toStored(`${config.root}${path.sep}`), production: config.isProduction, hmr: config.server.hmr !== false });
      if (!build) pruneOld(directory);
    },
  };
  return [...plugins, enable];
}
