import React from 'react';
import { shortcutRegistry } from '@/lib/shortcuts';

export function useProjectPickerList(selectedId: string | undefined) {
  const list = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => shortcutRegistry.suspend(), []);
  React.useLayoutEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selectedId]);
  return list;
}
