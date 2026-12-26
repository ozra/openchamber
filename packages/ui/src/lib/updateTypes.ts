export type UpdateInfo = {
  forkUpdate?: {
    current: string;
    latest: string | null;
    installedVersion?: string;
    latestVersion?: string;
    url: string;
    status: 'behind' | 'current' | 'unknown';
  };
  available: boolean;
  downloaded?: boolean;
  version?: string;
  currentVersion: string;
  body?: string;
  date?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  androidRelease?: { versionCode: number; version: string; sha256: string };
  nextSuggestedCheckInSec?: number;
  packageManager?: string;
  updateCommand?: string;
  installBlocked?: 'service-manager' | 'manual-install' | 'desktop-host' | 'opencode-version';
  requiredOpenCodeVersion?: string;
  openCodeVersion?: string;
};

export type UpdateProgress = {
  downloaded: number;
  total?: number;
};
