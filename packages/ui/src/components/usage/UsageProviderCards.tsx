import React from 'react';
import { QuotaProviderLogo } from '@/components/usage/QuotaProviderLogo';
import { useI18n } from '@/lib/i18n';
import {
  computePaceDelta,
  formatPaceAriaLabel,
  formatPaceDelta,
  formatQuotaResetLabel,
  formatQuotaResetRelative,
  formatQuotaWindowValueLabel,
  resolvePaceTone,
  useQuotaPaceNow,
} from '@/lib/quota';
import type { QuotaTone } from '@/lib/quota';
import { quotaWindowShowsPercent } from '@/lib/quota/utils';
import { cn } from '@/lib/utils';
import { useQuotaStore } from '@/stores/useQuotaStore';
import type { TimeFormatPreference } from '@/stores/useUIStore';
import type { UsageProviderGroup } from './usageGroups';

const toneToValueClass = (tone: QuotaTone): string => (
  tone === 'critical'
    ? 'text-[var(--status-error)]'
    : tone === 'warn'
      ? 'text-[var(--status-warning)]'
      : 'text-foreground'
);

export const UsageProviderCards: React.FC<{
  groups: UsageProviderGroup[];
  displayMode: 'usage' | 'remaining';
  timeFormatPreference: TimeFormatPreference;
  className?: string;
}> = ({ groups, displayMode, timeFormatPreference, className }) => {
  const { t } = useI18n();
  const resetDisplay = useQuotaStore((state) => state.resetDisplay);
  const now = useQuotaPaceNow(groups.length > 0);

  return (
    <div className={cn('space-y-1.5', className)}>
      {groups.map((group) => (
        <div key={group.providerId} className="min-w-0 rounded-xl bg-foreground/[0.03] p-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <QuotaProviderLogo providerId={group.providerId} className="size-4 shrink-0" />
            <span className="min-w-0 flex-1 truncate typography-ui-label font-medium text-foreground">
              {group.providerName}
            </span>
            {group.planLabel ? (
              <span className="shrink-0 typography-micro capitalize text-muted-foreground">
                {group.planLabel}
              </span>
            ) : null}
            {group.accountLabel ? (
              <span className="min-w-0 truncate typography-micro text-muted-foreground" title={group.accountLabel}>
                {group.accountLabel}
              </span>
            ) : null}
            {group.status && group.rows.length === 0 ? (
              <span className="shrink-0 truncate typography-micro text-muted-foreground">{group.status}</span>
            ) : null}
          </div>

          {group.rows.length > 0 ? (
            <div className="mt-1.5 space-y-1">
              {group.rows.map((row) => {
                const usedPercent = row.window.usedPercent;
                const paceDelta = displayMode === 'usage' && quotaWindowShowsPercent(row.window)
                  ? computePaceDelta(row.window, now)
                  : null;
                const displayPercent = displayMode === 'remaining'
                  ? row.window.remainingPercent
                  : row.window.usedPercent;
                const metricLabel = formatQuotaWindowValueLabel(row.window, displayPercent, t, displayMode);
                const metricText = metricLabel === '-' ? '' : paceDelta !== null
                  ? `${metricLabel} (${formatPaceDelta(paceDelta)})`
                  : metricLabel;
                const paceAria = paceDelta !== null && usedPercent !== null
                  ? formatPaceAriaLabel(t, usedPercent, paceDelta)
                  : undefined;
                const resetLabel = (resetDisplay === 'relative' ? formatQuotaResetRelative(row.window.resetAt, { now }) : null)
                  ?? formatQuotaResetLabel(
                    row.window.resetAt,
                    row.window.resetAfterFormatted ?? row.window.resetAtFormatted,
                    timeFormatPreference,
                    group.providerId,
                  );
                return (
                  <div key={row.key} className="flex min-w-0 items-baseline justify-between gap-3">
                    <span className="flex min-w-0 flex-1 items-baseline gap-1.5">
                      <span className="shrink-0 truncate typography-ui-label text-muted-foreground">
                        {row.subtitle ? `${row.subtitle} · ${row.label}` : row.label}
                      </span>
                      {resetLabel ? (
                        <span className="min-w-0 truncate typography-micro text-muted-foreground">
                          {resetLabel}
                        </span>
                      ) : null}
                    </span>
                    <span
                      aria-label={paceAria}
                      className={cn(
                        'shrink-0 typography-ui-label font-semibold tabular-nums',
                        toneToValueClass(resolvePaceTone(row.window, now)),
                      )}
                    >
                      {metricText}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : null}

          {group.status && group.rows.length > 0 ? (
            <div className="mt-1.5 typography-micro text-muted-foreground">{group.status}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
};
