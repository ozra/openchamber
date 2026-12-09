import { isBoolean, isString } from '../shared/object-guards.js';
import type { SanitizedSettings, SettingsDocument, UsageModelGroups } from './settings-helpers.js';
import { hasSettingsFields, isNumber } from './settings-object-fields.js';

type UsageModelGroupInput = {
  customGroups?: unknown;
  modelAssignments?: unknown;
  renamedGroups?: unknown;
};
type UsageGroupInput = {
  id?: unknown;
  label?: unknown;
  models?: unknown;
  order?: unknown;
};
const hasUsageGroupFields = (value: unknown): value is UsageGroupInput => Boolean(value);
const hasUsageModelGroupFields = (value: unknown): value is UsageModelGroupInput => value != null;
const hasUsageGroupLabels = (value: unknown): value is { id: string; label: string; models?: unknown; order?: unknown } => {
  if (!hasUsageGroupFields(value)) return false;
  return isString(value.id) && isString(value.label);
};


export function sanitizeUsageFields(
  candidate: SettingsDocument,
  result: SanitizedSettings,
) {
  if (hasSettingsFields(candidate.usageSelectedModels)) {
    const sanitized: Record<string, string[]> = {};
    for (const [providerId, models] of Object.entries(candidate.usageSelectedModels)) {
      if (Array.isArray(models)) {
        const validModels = models.filter((m) => isString(m) && m.length > 0);
        if (validModels.length > 0) {
          sanitized[providerId] = validModels;
        }
      }
    }
    if (Object.keys(sanitized).length > 0) {
      result.usageSelectedModels = sanitized;
    }
  }

  if (hasSettingsFields(candidate.usageCollapsedFamilies)) {
    const sanitized: Record<string, string[]> = {};
    for (const [providerId, families] of Object.entries(candidate.usageCollapsedFamilies)) {
      if (Array.isArray(families)) {
        const validFamilies = families.filter((f) => isString(f) && f.length > 0);
        if (validFamilies.length > 0) {
          sanitized[providerId] = validFamilies;
        }
      }
    }
    if (Object.keys(sanitized).length > 0) {
      result.usageCollapsedFamilies = sanitized;
    }
  }

  if (hasSettingsFields(candidate.usageExpandedFamilies)) {
    const sanitized: Record<string, string[]> = {};
    for (const [providerId, families] of Object.entries(candidate.usageExpandedFamilies)) {
      if (Array.isArray(families)) {
        const validFamilies = families.filter((f) => isString(f) && f.length > 0);
        if (validFamilies.length > 0) {
          sanitized[providerId] = validFamilies;
        }
      }
    }
    if (Object.keys(sanitized).length > 0) {
      result.usageExpandedFamilies = sanitized;
    }
  }

  if (hasSettingsFields(candidate.usageModelGroups)) {
    const sanitized: Record<string, UsageModelGroups> = {};
    for (const [providerId, rawConfig] of Object.entries(candidate.usageModelGroups)) {
      if (!hasUsageModelGroupFields(rawConfig)) {
        throw new TypeError(`Cannot read properties of ${rawConfig} (reading 'customGroups')`);
      }
      const config = rawConfig;

      const providerConfig: UsageModelGroups = {};

      if (Array.isArray(config.customGroups)) {
        const validGroups = config.customGroups
          .filter(hasUsageGroupLabels)
          .map((g) => ({
            id: g.id.slice(0, 64),
            label: g.label.slice(0, 128),
            models: Array.isArray(g.models)
              ? g.models.filter(isString).slice(0, 500)
              : [],
            order: isNumber(g.order) ? g.order : 0,
          }));
        if (validGroups.length > 0) {
          providerConfig.customGroups = validGroups;
        }
      }

      if (hasSettingsFields(config.modelAssignments)) {
        const assignments: Record<string, string> = {};
        for (const [model, groupId] of Object.entries(config.modelAssignments)) {
          if (isString(groupId)) {
            assignments[model] = groupId;
          }
        }
        if (Object.keys(assignments).length > 0) {
          providerConfig.modelAssignments = assignments;
        }
      }

      if (hasSettingsFields(config.renamedGroups)) {
        const renamed: Record<string, string> = {};
        for (const [groupId, label] of Object.entries(config.renamedGroups)) {
          if (isString(label)) {
            renamed[groupId] = label.slice(0, 128);
          }
        }
        if (Object.keys(renamed).length > 0) {
          providerConfig.renamedGroups = renamed;
        }
      }

      if (Object.keys(providerConfig).length > 0) {
        sanitized[providerId] = providerConfig;
      }
    }
    if (Object.keys(sanitized).length > 0) {
      result.usageModelGroups = sanitized;
    }
  }

  if (isBoolean(candidate.reportUsage)) {
    result.reportUsage = candidate.reportUsage;
  }
}
