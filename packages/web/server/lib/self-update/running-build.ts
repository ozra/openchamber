import { webPackagePaths } from '../web-package-paths.js';
import { runningBuild } from './fork-build.js';

export const forkBuild = runningBuild(webPackagePaths.root, import.meta.url.endsWith('.js'));
