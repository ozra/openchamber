import { isString } from '../shared/object-guards.js';
import type { SanitizedSettings, SettingsDocument, SettingsHelpersDependencies } from './settings-helpers.js';
import { isNumber } from './settings-object-fields.js';

const isInteger = (value: unknown): value is number => Number.isInteger(value);

export function sanitizeTunnelFields(
  candidate: SettingsDocument,
  result: SanitizedSettings,
  dependencies: Pick<SettingsHelpersDependencies,
    'normalizeTunnelBootstrapTtlMs' | 'normalizeTunnelSessionTtlMs' | 'normalizeTunnelProvider'
    | 'normalizeTunnelMode' | 'normalizeOptionalPath' | 'normalizeManagedRemoteTunnelHostname'
    | 'normalizeManagedRemoteTunnelPresets' | 'normalizeManagedRemoteTunnelPresetTokens'>,
) {
  const {
    normalizeTunnelBootstrapTtlMs,
    normalizeTunnelSessionTtlMs,
    normalizeTunnelProvider,
    normalizeTunnelMode,
    normalizeOptionalPath,
    normalizeManagedRemoteTunnelHostname,
    normalizeManagedRemoteTunnelPresets,
    normalizeManagedRemoteTunnelPresetTokens,
  } = dependencies;
  if (candidate.tunnelBootstrapTtlMs === null) {
    result.tunnelBootstrapTtlMs = null;
  } else if (isNumber(candidate.tunnelBootstrapTtlMs) && Number.isFinite(candidate.tunnelBootstrapTtlMs)) {
    result.tunnelBootstrapTtlMs = normalizeTunnelBootstrapTtlMs(candidate.tunnelBootstrapTtlMs);
  }
  if (isNumber(candidate.tunnelSessionTtlMs) && Number.isFinite(candidate.tunnelSessionTtlMs)) {
    result.tunnelSessionTtlMs = normalizeTunnelSessionTtlMs(candidate.tunnelSessionTtlMs);
  }
  if (isString(candidate.tunnelProvider)) {
    const provider = normalizeTunnelProvider(candidate.tunnelProvider);
    if (provider) {
      result.tunnelProvider = provider;
    }
  }
  if (isString(candidate.tunnelMode)) {
    result.tunnelMode = normalizeTunnelMode(candidate.tunnelMode);
  }
  if (isInteger(candidate.tunnelHttpsPort) && candidate.tunnelHttpsPort >= 1 && candidate.tunnelHttpsPort <= 65535) {
    result.tunnelHttpsPort = candidate.tunnelHttpsPort;
  }
  if (candidate.managedLocalTunnelConfigPath === null) {
    result.managedLocalTunnelConfigPath = null;
  } else if (isString(candidate.managedLocalTunnelConfigPath)) {
    const trimmed = candidate.managedLocalTunnelConfigPath.trim();
    result.managedLocalTunnelConfigPath = trimmed.length > 0 ? normalizeOptionalPath(trimmed) : null;
  }
  if (isString(candidate.managedRemoteTunnelHostname)) {
    const hostname = normalizeManagedRemoteTunnelHostname(candidate.managedRemoteTunnelHostname);
    result.managedRemoteTunnelHostname = hostname;
  }
  if (candidate.managedRemoteTunnelToken === null) {
    result.managedRemoteTunnelToken = null;
  } else if (isString(candidate.managedRemoteTunnelToken)) {
    result.managedRemoteTunnelToken = candidate.managedRemoteTunnelToken.trim();
  }
  const managedRemoteTunnelPresets = normalizeManagedRemoteTunnelPresets(candidate.managedRemoteTunnelPresets);
  if (managedRemoteTunnelPresets) {
    result.managedRemoteTunnelPresets = managedRemoteTunnelPresets;
  }
  const managedRemoteTunnelPresetTokens = normalizeManagedRemoteTunnelPresetTokens(candidate.managedRemoteTunnelPresetTokens);
  if (managedRemoteTunnelPresetTokens) {
    result.managedRemoteTunnelPresetTokens = managedRemoteTunnelPresetTokens;
  }
  if (isString(candidate.managedRemoteTunnelSelectedPresetId)) {
    const id = candidate.managedRemoteTunnelSelectedPresetId.trim();
    result.managedRemoteTunnelSelectedPresetId = id || undefined;
  }

}
