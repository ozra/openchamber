export const MOBILE_ZOOM = { min: 75, max: 175, step: 5, default: 100 } as const;

export function normalizeMobileZoom(percent: number): number {
  const { min, max, step } = MOBILE_ZOOM;
  if (!Number.isFinite(percent)) return MOBILE_ZOOM.default;
  return Math.min(max, Math.max(min, Math.round(percent / step) * step));
}

export function mobileZoomScale(): number {
  return Number(document.documentElement.style.getPropertyValue('--oc-mobile-zoom')) || 1;
}
