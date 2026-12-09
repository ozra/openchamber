import { useEffect, type RefObject } from 'react';

import { KEYBOARD_SHOW_MS, keyboardKeyframes } from '@/lib/mobileKeyboardTiming';

export function useMobileOverlayKeyboardFollow(
  active: boolean,
  surfaceRef: RefObject<HTMLDivElement | null>,
  sheetRef: RefObject<HTMLDivElement | null>,
): void {
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!active || !surface) return;
    const readInset = () => Number.parseFloat(getComputedStyle(surface).getPropertyValue('--oc-keyboard-inset')) || 0;
    let inset = readInset();
    let slide: Animation | null = null;
    const follow = () => {
      const next = readInset();
      const delta = next - inset;
      inset = next;
      const sheet = sheetRef.current;
      if (!sheet || Math.abs(delta) < 1 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const current = slide ? Number.parseFloat(getComputedStyle(sheet).translate.split(' ')[1] ?? '0') || 0 : 0;
      slide?.cancel();
      const from = current + delta;
      slide = sheet.animate(
        keyboardKeyframes((position) => ({ translate: `0 ${from * (1 - position)}px` })),
        { duration: KEYBOARD_SHOW_MS, easing: 'linear' },
      );
    };
    window.addEventListener('oc:keyboard-anim', follow);
    return () => {
      window.removeEventListener('oc:keyboard-anim', follow);
      slide?.cancel();
    };
  }, [active, surfaceRef, sheetRef]);
}
