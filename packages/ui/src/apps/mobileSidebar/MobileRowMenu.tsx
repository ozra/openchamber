import React from 'react';
import { ContextMenu as BaseContextMenu } from '@base-ui/react/context-menu';
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/components/ui/context-menu';

export const MobileRowMenu: React.FC<{
  disabled?: boolean;
  blockOutsideTap?: boolean;
  menu: React.ReactNode;
  children: React.ReactNode;
}> = ({ disabled = false, blockOutsideTap, menu, children }) => {
  const openedByPress = React.useRef(false);
  const [open, setOpen] = React.useState(false);
  return (
    <ContextMenu
      disabled={disabled}
      open={blockOutsideTap ? open : undefined}
      onOpenChange={(next, details) => {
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
            className="fixed inset-0 z-50 touch-none"
            onPointerDown={() => { openedByPress.current = false; }}
            onClick={() => { if (!openedByPress.current) setOpen(false); }}
          />
        </BaseContextMenu.Portal>
      )}
      <ContextMenuContent>{menu}</ContextMenuContent>
    </ContextMenu>
  );
};
