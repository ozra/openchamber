import React from 'react';
import { ContextMenu as Menu } from '@base-ui/react/context-menu';
import { Icon } from '@/components/icon/Icon';
import type { IconName } from '@/components/icon/icons';
import { ContextMenuItem } from '@/components/ui/context-menu';
import { handleDropdownNavigationKey } from '@/components/ui/dropdown-navigation';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useSessionDisplayStore } from '@/stores/useSessionDisplayStore';

export type SessionShortcut = { icon: IconName; label: string; caption?: string; run?: () => void };

export function SessionTileMenu({ close, remove, title, shortcuts, children, unavailable, hint }: {
  close: () => void;
  remove: () => void;
  title: string;
  shortcuts: [SessionShortcut, SessionShortcut, SessionShortcut, SessionShortcut, SessionShortcut, SessionShortcut];
  children: React.ReactNode;
  unavailable: string | null;
  hint?: string;
}) {
  const { t, direction } = useI18n();
  const labels = useSessionDisplayStore((s) => s.mobileSessionGridLabels);
  const [armed, setArmed] = React.useState(false);
  const [more, setMore] = React.useState(false);
  const pressedInside = React.useRef(false);
  const [safeArea, setSafeArea] = React.useState<HTMLDivElement | null>(null);
  const [archive, rename, read, work, copy, move] = shortcuts;
  const tiles: SessionShortcut[] = [
    {
      icon: 'delete-bin',
      label: armed ? t('mobile.sessions.confirmDeleteSessionAria', { title }) : t('mobile.sessions.deleteSessionAria', { title }),
      caption: armed ? t('mobile.sessions.grid.confirm') : t('mobile.sessions.grid.delete'),
      run: armed ? remove : () => setArmed(true),
    },
    archive, rename, read,
    { icon: 'close', label: t('dialog.common.actions.close'), run: close },
    work, copy, move,
    { icon: 'more', label: t('sessions.sidebar.header.actions.more'), run: () => { setArmed(false); setMore(true); } },
  ];
  return (
      <>
        <div ref={setSafeArea} className="pointer-events-none fixed" style={{
          inset: 'var(--oc-safe-area-top, 0px) var(--oc-safe-area-right, 0px) var(--oc-safe-area-bottom, 0px) var(--oc-safe-area-left, 0px)',
        }} />
        <Menu.Positioner
          style={{ zoom: 'calc(1 / var(--oc-mobile-zoom, 1))' }}
          positionMethod="fixed"
          side="bottom"
          align="center"
          alignOffset={({ anchor }) => (direction === 'rtl' ? anchor.width : -anchor.width) / 2}
          sideOffset={({ anchor, positioner }) => -anchor.height - (more ? positioner.height : positioner.width) / 2}
          collisionAvoidance={{ side: 'shift', align: 'shift', fallbackAxisSide: 'none' }}
          collisionPadding={8}
          collisionBoundary={safeArea ?? undefined}
          className="z-50"
        >
          <Menu.Popup
            style={{
              zoom: 'var(--oc-mobile-zoom, 1)',
              maxWidth: 'calc(var(--available-width) / var(--oc-mobile-zoom, 1))',
            }}
            className={cn('touch-manipulation outline-none', more
              ? 'w-60 max-h-[75dvh] overflow-y-auto rounded-xl bg-popover p-1 shadow-lg [&_[role=menuitem]]:min-h-11'
              : 'grid w-[228px] grid-cols-3 gap-[12px]')}
            onPointerDownCapture={() => { pressedInside.current = true; }}
            onClickCapture={(event) => {
              if (pressedInside.current || event.detail === 0) return;
              event.preventDefault();
              event.stopPropagation();
            }}
            onKeyDownCapture={(event) => {
              if (!event.repeat || (event.key !== 'Enter' && event.key !== ' ')) return;
              event.preventDefault();
              event.stopPropagation();
            }}
            onClick={(event) => { if (event.target === event.currentTarget) close(); }}
            onKeyDown={(event) => handleDropdownNavigationKey(event, (key) => {
              event.currentTarget.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
            })}
          >
            {more ? <>
              <ContextMenuItem closeOnClick={false} onClick={() => setMore(false)}>
                <Icon name="arrow-left" className="size-5 text-foreground" />
                {t('header.actions.backAria')}
              </ContextMenuItem>
              {children}
            </> : tiles.map(({ icon, label, caption, run }, index) => (
              <ContextMenuItem
                key={icon}
                aria-label={label}
                disabled={!run || (!!unavailable && index !== 4)}
                closeOnClick={index !== 8 && (index !== 0 || armed)}
                onClick={run}
                className={cn(
                  'aspect-square w-full flex-col justify-center gap-1 rounded-[19px] bg-background p-0.5 text-center text-foreground shadow-lg dark:bg-surface-elevated active:brightness-90 data-[disabled]:opacity-100 data-[disabled]:text-muted-foreground',
                  index === 0 && 'translate-x-1.5 translate-y-1.5 rtl:-translate-x-1.5 text-destructive',
                  index === 0 && armed && 'bg-destructive text-destructive-foreground dark:bg-destructive hover:bg-destructive data-[highlighted]:bg-destructive',
                  index === 2 && '-translate-x-1.5 translate-y-1.5 rtl:translate-x-1.5',
                  index === 6 && 'translate-x-1.5 -translate-y-1.5 rtl:-translate-x-1.5',
                  index === 8 && '-translate-x-1.5 -translate-y-1.5 rtl:translate-x-1.5',
                )}
              >
                <Icon name={icon} className="size-6 text-current" />
                {labels && index !== 4 && <span className="text-[length:var(--text-micro)] leading-[1.1]">{caption ?? label}</span>}
              </ContextMenuItem>
            ))}
            {!more && (unavailable || hint) && <div className="col-span-3 max-w-56 rounded-xl bg-popover p-2 typography-meta text-foreground">{unavailable || hint}</div>}
          </Menu.Popup>
        </Menu.Positioner>
      </>
  );
}
