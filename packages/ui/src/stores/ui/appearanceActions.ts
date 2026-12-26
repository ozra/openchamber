import { SEMANTIC_TYPOGRAPHY, getTypographyVariable } from '@/lib/typography';
import type { SemanticTypographyKey } from '@/lib/typography';
import type { UIStoreSlice } from './types';
import { getSafeStorage } from '../utils/safeStorage';
import { MOBILE_ZOOM, normalizeMobileZoom } from '@/lib/mobileZoom';
import { MOBILE_TIMELINE_WIDTH } from '@/components/chat/components/timelineRail/chatRailKind';

const SPACING_KEY = 'openchamber.spacingDensity';
const LINE_KEY = 'openchamber.relativeLineDensity';
const TIMELINE_KEY = 'openchamber.mobileTimelineWidth';
const ZOOM_KEY = 'openchamber.mobileZoom';

export const followDeviceDensity = (apply: (spacing: number | undefined, lines: number | undefined, width: number | undefined, zoom: number) => void) => {
  const read = (key: string, min: number, max: number) => {
    const value = Number(getSafeStorage().getItem(key));
    return value >= min && value <= max ? value : undefined;
  };
  const refresh = () => apply(
    read(SPACING_KEY, 25, 200),
    read(LINE_KEY, 75, 125),
    read(TIMELINE_KEY, MOBILE_TIMELINE_WIDTH.min, MOBILE_TIMELINE_WIDTH.max),
    normalizeMobileZoom(read(ZOOM_KEY, MOBILE_ZOOM.min, MOBILE_ZOOM.max) ?? MOBILE_ZOOM.default),
  );
  const onStorage = (event: StorageEvent) => {
    if (event.key === SPACING_KEY || event.key === LINE_KEY || event.key === TIMELINE_KEY || event.key === ZOOM_KEY) refresh();
  };
  window.addEventListener('storage', onStorage);
  refresh();
  return () => window.removeEventListener('storage', onStorage);
};

export const createAppearanceActions: UIStoreSlice<
  | 'setTheme'
  | 'setFontSize'
  | 'setChatFontSize'
  | 'setTerminalFontSize'
  | 'setEditorFontSize'
  | 'setUiFont'
  | 'setMonoFont'
  | 'setCustomUiFont'
  | 'setCustomMonoFont'
  | 'setUiFontWeight'
  | 'setPadding'
  | 'setRelativeLineDensity'
  | 'setMobileTimelineWidth'
  | 'setMobileZoom'
  | 'setCornerRadius'
  | 'applyTypography'
  | 'applyPadding'
  | 'applyTheme'
> = (set, get) => ({
  setTheme: (theme) => {
    set({ theme });
    get().applyTheme();
  },

  setFontSize: (size) => {
    const clampedSize = Math.max(50, Math.min(200, size));
    set({ fontSize: clampedSize });
    get().applyTypography();
  },

  setChatFontSize: (size) => {
    set({ chatFontSize: Math.max(50, Math.min(200, Math.round(size))) });
  },

  setTerminalFontSize: (size) => {
    const rounded = Math.round(size);
    const clamped = Math.max(9, Math.min(52, rounded));
    set({ terminalFontSize: clamped });
  },

  setEditorFontSize: (size) => {
    const rounded = Math.round(size);
    const clamped = Math.max(9, Math.min(32, rounded));
    set({ editorFontSize: clamped });
  },

  setUiFont: (font) => {
    set({ uiFont: font });
  },

  setMonoFont: (font) => {
    set({ monoFont: font });
  },

  setCustomUiFont: (family) => {
    set({ customUiFont: family.slice(0, 100) });
  },

  setCustomMonoFont: (family) => {
    set({ customMonoFont: family.slice(0, 100) });
  },

  setUiFontWeight: (weight) => {
    set({ uiFontWeight: weight });
  },

  setPadding: (size) => {
    const clampedSize = Math.max(25, Math.min(200, size));
    getSafeStorage().setItem(SPACING_KEY, String(clampedSize));
    set({ padding: clampedSize });
    get().applyPadding();
  },

  setRelativeLineDensity: (density) => {
    const relativeLineDensity = Math.max(75, Math.min(125, density));
    getSafeStorage().setItem(LINE_KEY, String(relativeLineDensity));
    set({ relativeLineDensity });
    get().applyPadding();
  },

  setMobileZoom: (percent) => {
    const mobileZoom = normalizeMobileZoom(percent);
    getSafeStorage().setItem(ZOOM_KEY, String(mobileZoom));
    set({ mobileZoom });
  },

  setMobileTimelineWidth: (width) => {
    const { min, max } = MOBILE_TIMELINE_WIDTH;
    const mobileTimelineWidth = Math.max(min, Math.min(max, Math.round(width)));
    getSafeStorage().setItem(TIMELINE_KEY, String(mobileTimelineWidth));
    set({ mobileTimelineWidth });
  },

  setCornerRadius: (radius) => {
    set({ cornerRadius: radius });
  },

  applyTypography: () => {
    const { fontSize } = get();
    const root = document.documentElement;

    const scale = fontSize / 100;

    const entries = Object.entries(SEMANTIC_TYPOGRAPHY) as Array<[SemanticTypographyKey, string]>;

    if (scale === 1) {
      root.style.removeProperty('font-size');
      for (const [key] of entries) {
        root.style.removeProperty(getTypographyVariable(key));
      }
      return;
    }

    root.style.fontSize = `${scale * 100}%`;

    for (const [key] of entries) root.style.removeProperty(getTypographyVariable(key));
  },

  applyPadding: () => {
    const { padding, relativeLineDensity } = get();
    const root = document.documentElement;

    const scale = padding / 100;

    if (scale === 1 && relativeLineDensity === 100) {
      root.style.removeProperty('--padding-scale');
      root.style.removeProperty('--line-height-scale');
      return;
    }

    root.style.setProperty('--padding-scale', Math.sqrt(scale).toString());
    const lineHeightScale = (1 + (scale - 1) * 0.3) * 100 / relativeLineDensity;
    root.style.setProperty('--line-height-scale', lineHeightScale.toString());
  },

  applyTheme: () => {
    const { theme } = get();
    const root = document.documentElement;

    root.classList.remove('light', 'dark');

    if (theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      root.classList.add(systemTheme);
    } else {
      root.classList.add(theme);
    }
  },
});
