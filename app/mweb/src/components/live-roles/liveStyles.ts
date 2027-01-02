import { layout, radii } from '@duncit/auth-tokens';
import { BUTTON_SIZES, type ButtonSize } from '@duncit/buttons';

/** The quiet fill behind discs, tracks and thumbnails; the theme publishes it per mode. */
export const SOFT = 'var(--duncit-soft)';

export const TOUCH_TARGET = layout.touchTargetIos;

export const LINE_SX = {
  display: 'block',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
} as const;

/** A line of text drawn as the native app draws it: the font's own line box, no tracking. */
export const liveText = (fontSize: number, fontWeight: number, color = 'text.primary') => ({
  m: 0,
  fontSize,
  fontWeight,
  color,
  lineHeight: 'normal',
  letterSpacing: 'normal',
});

/** A card of the live pages: the surface, with the large corner. */
export const LIVE_CARD_SX = { borderRadius: `${radii.lg}px`, bgcolor: 'background.paper' } as const;

/** A button at the shared sizes the native app draws, with the screen's own corner. */
export const liveButtonSx = (size: ButtonSize, radius: number) => ({
  height: BUTTON_SIZES[size].height,
  px: `${BUTTON_SIZES[size].paddingHorizontal}px`,
  py: 0,
  fontSize: BUTTON_SIZES[size].fontSize,
  borderRadius: `${radius}px`,
});

/** The neutral outline: ink for both the edge and the words. */
export const INK_OUTLINE_SX = { borderColor: 'text.primary' } as const;
