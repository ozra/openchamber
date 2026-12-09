import { useDurationTickerNow } from '@/hooks/useDurationTicker';
import type { I18nContextValue } from '@/lib/i18n/react-context';
import type { UsageWindow } from '@/types';
import { isFiniteNumber, resolveUsageTone, type QuotaTone } from './utils';

const WINDOW_START_SKEW_MS = 5_000;

export const computePaceDelta = (window: UsageWindow, now: number): number | null => {
  const { usedPercent, windowSeconds, resetAt } = window;
  if (!isFiniteNumber(usedPercent)) return null;
  if (!isFiniteNumber(windowSeconds) || windowSeconds <= 0) return null;
  if (!isFiniteNumber(resetAt)) return null;

  const windowStartMs = resetAt - windowSeconds * 1000;
  if (now < windowStartMs - WINDOW_START_SKEW_MS) return null;
  if (now >= resetAt) return null;

  const elapsedSeconds = Math.min(Math.max((now - windowStartMs) / 1000, 0), windowSeconds);
  const elapsedPercent = (100 * elapsedSeconds) / windowSeconds;
  return usedPercent - elapsedPercent;
};

export const getPaceDisplayMagnitude = (delta: number): number => {
  if (!Number.isFinite(delta)) return 0;
  const whole = Math.round(delta);
  if (whole !== 0) return whole;
  if (delta === 0) return 0;
  const tenth = Math.round(delta * 10) / 10;
  if (tenth !== 0) return tenth;
  return delta > 0 ? 0.1 : -0.1;
};

export const formatPaceDelta = (delta: number): string => {
  const magnitude = getPaceDisplayMagnitude(delta);
  if (magnitude === 0) return '0%';
  return `${magnitude > 0 ? '+' : '-'}${Math.abs(magnitude)}%`;
};

export const resolvePaceTone = (window: UsageWindow, now: number): QuotaTone => {
  const paceDelta = computePaceDelta(window, now);
  if (paceDelta === null) return resolveUsageTone(window.usedPercent);
  return paceDelta > 0 ? 'warn' : 'safe';
};

export const formatPaceAriaLabel = (
  t: I18nContextValue['t'],
  usedPercent: number,
  delta: number,
): string => {
  const magnitude = Math.abs(getPaceDisplayMagnitude(delta));
  const used = Math.round(usedPercent);
  if (magnitude === 0) {
    return t('quota.pace.aria.onPace', { used });
  }
  if (delta > 0) {
    return magnitude === 1
      ? t('quota.pace.aria.aheadOne', { used })
      : t('quota.pace.aria.aheadMany', { used, delta: magnitude });
  }
  return magnitude === 1
    ? t('quota.pace.aria.behindOne', { used })
    : t('quota.pace.aria.behindMany', { used, delta: magnitude });
};

export const useQuotaPaceNow = (enabled: boolean): number => {
  return useDurationTickerNow(enabled);
};
