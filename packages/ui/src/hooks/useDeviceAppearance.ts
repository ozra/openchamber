import React from 'react';
import { useDeviceInfo } from '@/lib/device';
import { useUIStore } from '@/stores/useUIStore';
import { followDeviceDensity } from '@/stores/ui/appearanceActions';
import { adoptWithoutSaving } from '@/stores/ui/persistence';

export function useDeviceAppearance(): void {
  const fontSize = useUIStore((state) => state.fontSize);
  const applyTypography = useUIStore((state) => state.applyTypography);
  const padding = useUIStore((state) => state.padding);
  const relativeLineDensity = useUIStore((state) => state.relativeLineDensity);
  const timelineWidth = useUIStore((state) => state.mobileTimelineWidth);
  const { isMobile } = useDeviceInfo();
  const mobileZoom = useUIStore((state) => state.mobileZoom);
  const applyPadding = useUIStore((state) => state.applyPadding);

  React.useLayoutEffect(() => followDeviceDensity((spacing, lines, width, mobileZoom) => {
    const current = useUIStore.getState();
    const padding = spacing ?? current.padding;
    const relativeLineDensity = lines ?? current.relativeLineDensity;
    const mobileTimelineWidth = width ?? current.mobileTimelineWidth;
    if (padding === current.padding && relativeLineDensity === current.relativeLineDensity
      && mobileTimelineWidth === current.mobileTimelineWidth && mobileZoom === current.mobileZoom) return;
    adoptWithoutSaving(() => useUIStore.setState({ padding, relativeLineDensity, mobileTimelineWidth, mobileZoom }));
  }), []);

  React.useLayoutEffect(() => {
    if (!isMobile || mobileZoom === 100) return;
    const root = document.documentElement;
    root.style.setProperty('--oc-mobile-zoom', String(mobileZoom / 100));
    return () => { root.style.removeProperty('--oc-mobile-zoom'); };
  }, [isMobile, mobileZoom]);

  React.useLayoutEffect(() => {
    document.documentElement.style.setProperty('--mobile-timeline-width', `${timelineWidth}px`);
  }, [timelineWidth]);

  React.useLayoutEffect(() => {
    applyTypography();
    applyPadding();
  }, [fontSize, applyTypography, padding, relativeLineDensity, applyPadding]);
}
