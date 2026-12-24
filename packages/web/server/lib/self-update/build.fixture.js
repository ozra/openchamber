import fs from 'node:fs';
import path from 'node:path';
import { vi } from 'vitest';
import { webPackagePaths } from '../web-package-paths.js';

export async function loadBuildFixture(revision) {
  const stamp = path.join(webPackagePaths.dist, 'fork-commit.txt');
  const { existsSync, readFileSync } = fs;
  const exists = vi.spyOn(fs, 'existsSync').mockImplementation(file => file === stamp || existsSync(file));
  const read = vi.spyOn(fs, 'readFileSync').mockImplementation((file, ...args) =>
    file === stamp ? revision : readFileSync(file, ...args));
  try {
    return await import('./running-build.js');
  } finally {
    read.mockRestore();
    exists.mockRestore();
  }
}
