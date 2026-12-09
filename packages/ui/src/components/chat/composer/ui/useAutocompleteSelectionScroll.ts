import React from 'react';

const listScrollerOf = (item: HTMLElement): HTMLElement | null => {
  for (let node = item.parentElement; node; node = node.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
};

const revealInList = (item: HTMLElement): void => {
  const list = listScrollerOf(item);
  if (!list) return;
  const itemBox = item.getBoundingClientRect();
  const listBox = list.getBoundingClientRect();
  if (itemBox.top < listBox.top) list.scrollTop -= listBox.top - itemBox.top;
  else if (itemBox.bottom > listBox.bottom) list.scrollTop += itemBox.bottom - listBox.bottom;
};

export function useAutocompleteSelectionScroll(
  selectedIndex: number,
  itemRefs: React.RefObject<(HTMLDivElement | null)[]>,
) {
  const listRef = React.useRef<HTMLElement | null>(null);
  const [keyboardRequest, onKeyboardNavigate] = React.useReducer((value: number) => value + 1, 0);

  React.useLayoutEffect(() => {
    const item = itemRefs.current[selectedIndex];
    if (item) revealInList(item);
  }, [selectedIndex, keyboardRequest, itemRefs]);

  return { listRef, onKeyboardNavigate };
}
