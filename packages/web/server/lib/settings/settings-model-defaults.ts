import { z } from 'zod';

import { asNonEmptyString } from '../shared/guards.js';
import { isBoolean, isString } from '../shared/object-guards.js';
import type { SanitizedSettings, SettingsDocument, SettingsHelpersDependencies } from './settings-helpers.js';

const lastSelectedModelSchema = z.string().trim().min(1).max(512);

export function sanitizeModelDefaults(
  candidate: SettingsDocument,
  result: SanitizedSettings,
  { normalizeStringArray }: Pick<SettingsHelpersDependencies, 'normalizeStringArray'>,
) {
  if (isString(candidate.defaultModel)) {
    const trimmed = candidate.defaultModel.trim();
    result.defaultModel = trimmed.length > 0 ? trimmed : undefined;
  }
  const lastSelectedModel = lastSelectedModelSchema.safeParse(candidate.lastSelectedModel);
  if (lastSelectedModel.success) {
    result.lastSelectedModel = lastSelectedModel.data;
  }
  if (isString(candidate.defaultVariant)) {
    const trimmed = candidate.defaultVariant.trim();
    result.defaultVariant = trimmed.length > 0 ? trimmed : undefined;
  }
  if (isString(candidate.defaultAgent)) {
    const trimmed = candidate.defaultAgent.trim();
    result.defaultAgent = trimmed.length > 0 ? trimmed : undefined;
  }
  if (isBoolean(candidate.smallModelUseDefault)) {
    result.smallModelUseDefault = candidate.smallModelUseDefault;
  }
  if (isString(candidate.smallModelOverride)) {
    const trimmed = candidate.smallModelOverride.trim();
    result.smallModelOverride = trimmed.length > 0 ? trimmed : undefined;
  }
  if (candidate.smallModelVariant !== undefined) {
    result.smallModelVariant = asNonEmptyString(candidate.smallModelVariant) ?? undefined;
  }
  if (isString(candidate.walkthroughModelOverride)) {
    const trimmed = candidate.walkthroughModelOverride.trim();
    result.walkthroughModelOverride = trimmed.length > 0 ? trimmed : undefined;
  }
  if (candidate.walkthroughModelVariant !== undefined) {
    result.walkthroughModelVariant = asNonEmptyString(candidate.walkthroughModelVariant) ?? undefined;
  }
  for (const key of ['fallbackModel', 'fallbackVariant', 'chatsDefaultModel', 'chatsDefaultVariant', 'chatsDefaultAgent'] as const) {
    const value = z.string().trim().safeParse(candidate[key]);
    if (value.success) result[key] = value.data.length > 0 ? value.data : undefined;
  }
  if (Array.isArray(candidate.accountSwitchProviders)) {
    result.accountSwitchProviders = normalizeStringArray(candidate.accountSwitchProviders);
  }
  if (isString(candidate.defaultGitIdentityId)) {
    const trimmed = candidate.defaultGitIdentityId.trim();
    result.defaultGitIdentityId = trimmed.length > 0 ? trimmed : undefined;
  }
}
