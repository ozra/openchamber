export const hasSettingsFields = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object');
export const isNumber = (value: unknown): value is number => typeof value === 'number';
