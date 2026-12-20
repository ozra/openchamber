import React from 'react';
import { Menu } from '@base-ui/react/menu';
import { Icon } from '@/components/icon/Icon';
import type { IconName } from '@/components/icon/icons';
import { ContextMenuItem } from '@/components/ui/context-menu';
import { handleDropdownNavigationKey } from '@/components/ui/dropdown-navigation';
import { useMenuWindowDismiss } from '@/components/ui/menu-window-dismiss';
import { useI18n } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useSessionDisplayStore } from '@/stores/useSessionDisplayStore';

export type SessionTap = { x: number; y: number; time: number; id: string };
export type SessionShortcut = { icon: IconName; label: string; caption?: string; run?: () => void };

export function SessionTileMenu({ tap, close, open, remove, title, shortcuts, children, unavailable, hint }: {
  tap: SessionTap;
  close: () => void;
  open: () => void;
  remove: () => void;
  title: string;
  shortcuts: [SessionShortcut, SessionShortcut, SessionShortcut, SessionShortcut, SessionShortcut, SessionShortcut];
  children: React.ReactNode;
  unavailable: string | null;
  hint?: string;
}) {
  const { t } = useI18n();
  const labels = useSessionDisplayStore((s) => s.mobileSessionGridLabels);
  const [armed, setArmed] = React.useState(false);
  const [more, setMore] = React.useState(false);
  const actionsRef = useMenuWindowDismiss(true);
  const [safeArea, setSafeArea] = React.useState<HTMLDivElement | null>(null);
  const anchor = React.useMemo(() => ({ getBoundingClientRect: () => new DOMRect(tap.x, tap.y, 0, 0) }), [tap]);
  const [archive, rename, read, work, copy, move] = shortcuts;
  const firstTap = React.useRef(true);
  const capture = (event: React.MouseEvent) => {
    const repeat = firstTap.current && event.detail > 0 && event.timeStamp - tap.time < 370
      && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) < 24;
    firstTap.current = false;
    if (repeat) {
      event.preventDefault();
      event.stopPropagation();
      close();
      open();
    }
  };
  const tiles: SessionShortcut[] = [
    {
      icon: 'delete-bin',
      label: armed ? t('mobile.sessions.confirmDeleteSessionAria', { title }) : t('mobile.sessions.deleteSessionAria', { title }),
      caption: armed ? t('mobile.sessions.grid.confirm') : t('mobile.sessions.grid.delete'),
      run: armed ? remove : () => setArmed(true),
    },
    archive, rename, read,
    { icon: 'chat-3', label: t('mobile.sessions.grid.openAria', { title }), caption: t('mobile.sessions.grid.open'), run: open },
    work, copy, move,
    { icon: 'more', label: t('sessions.sidebar.header.actions.more'), run: () => { setArmed(false); setMore(true); } },
  ];
  return (
    <Menu.Root open actionsRef={actionsRef} onOpenChange={(next, details) => {
      if (details.reason === 'outside-press') details.cancel();
      else if (!next) close();
    }}>
      <Menu.Portal>
        <div ref={setSafeArea} className="pointer-events-none fixed" style={{
          inset: 'var(--oc-safe-area-top, 0px) var(--oc-safe-area-right, 0px) var(--oc-safe-area-bottom, 0px) var(--oc-safe-area-left, 0px)',
        }} />
        <Menu.Backdrop className="fixed inset-0 z-50 touch-none bg-background/35" onClickCapture={capture} onClick={close} />
        <Menu.Positioner
          anchor={anchor}
          positionMethod="fixed"
          side="bottom"
          sideOffset={({ positioner }) => -(more ? positioner.height : positioner.width) / 2}
          collisionAvoidance={{ side: 'shift', align: 'shift', fallbackAxisSide: 'none' }}
          collisionPadding={8}
          collisionBoundary={safeArea ?? undefined}
          className="z-50"
        >
          <Menu.Popup
            className={cn('touch-manipulation outline-none', more
              ? 'w-60 max-h-[75dvh] overflow-y-auto rounded-xl bg-popover p-1 shadow-lg [&_[role=menuitem]]:min-h-11'
              : 'grid w-[228px] grid-cols-3 gap-[12px]')}
            onClickCapture={capture}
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
                  'size-[68px] flex-col justify-center gap-1 rounded-[19px] bg-background p-0.5 text-center text-foreground shadow-lg dark:bg-surface-elevated active:brightness-90 data-[disabled]:opacity-100 data-[disabled]:text-muted-foreground',
                  index === 0 && 'translate-x-1.5 translate-y-1.5 rtl:-translate-x-1.5 text-destructive',
                  index === 0 && armed && 'bg-destructive text-destructive-foreground dark:bg-destructive hover:bg-destructive data-[highlighted]:bg-destructive',
                  index === 2 && '-translate-x-1.5 translate-y-1.5 rtl:translate-x-1.5',
                  index === 4 && 'bg-foreground text-background dark:bg-foreground hover:bg-foreground data-[highlighted]:bg-foreground',
                  index === 6 && 'translate-x-1.5 -translate-y-1.5 rtl:-translate-x-1.5',
                  index === 8 && '-translate-x-1.5 -translate-y-1.5 rtl:translate-x-1.5',
                )}
              >
                <Icon name={icon} className="size-6 text-current" />
                {labels && <span className="text-[length:var(--text-micro)] leading-[1.1]">{caption ?? label}</span>}
              </ContextMenuItem>
            ))}
            {!more && (unavailable || hint) && <div className="col-span-3 max-w-56 rounded-xl bg-popover p-2 typography-meta text-foreground">{unavailable || hint}</div>}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
