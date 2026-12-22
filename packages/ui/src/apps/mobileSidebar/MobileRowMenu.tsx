import React from 'react';
import { ContextMenu as BaseContextMenu } from '@base-ui/react/context-menu';
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu';

type RenderGrid = (close: () => void) => React.ReactNode;

function GridContent({ render, close }: { render: RenderGrid; close: () => void }) {
  return render(close);
}

export const MobileRowMenu: React.FC<{
  disabled?: boolean;
  blockOutsideTap?: boolean;
  menu: React.ReactNode;
  renderGrid?: RenderGrid;
  children: React.ReactNode;
}> = ({ disabled = false, blockOutsideTap, menu, renderGrid, children }) => {
  const openedByPress = React.useRef(false);
  const [open, setOpen] = React.useState(false);
  return (
    <ContextMenu
      disabled={disabled}
      open={blockOutsideTap ? open : undefined}
      onOpenChange={(next, details) => {
        if (renderGrid && details.reason === 'outside-press') return details.cancel();
        if (blockOutsideTap) setOpen(next);
        openedByPress.current = next && details.event.type.startsWith('touch');
      }}
    >
      <ContextMenuTrigger
        render={<div />}
        onTouchStart={() => { openedByPress.current = false; }}
        onClickCapture={(event) => {
          if (!openedByPress.current) return;
          openedByPress.current = false;
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {children}
      </ContextMenuTrigger>
      {blockOutsideTap && (
        <BaseContextMenu.Portal>
          <BaseContextMenu.Backdrop
            className={renderGrid ? 'fixed inset-0 z-50 touch-none bg-background/35' : 'fixed inset-0 z-50 touch-none'}
            onPointerDown={() => { openedByPress.current = false; }}
            onClick={() => { if (!openedByPress.current) setOpen(false); }}
          />
        </BaseContextMenu.Portal>
      )}
      {renderGrid ? (
        <BaseContextMenu.Portal>
          <GridContent render={renderGrid} close={() => setOpen(false)} />
        </BaseContextMenu.Portal>
      ) : <ContextMenuContent>{menu}</ContextMenuContent>}
    </ContextMenu>
  );
};
