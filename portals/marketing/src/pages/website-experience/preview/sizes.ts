/** The screens a preview can be looked at on. */
export const SIZES = ['DESKTOP', 'TABLET', 'MOBILE', 'CUSTOM'] as const;
export type PreviewSize = (typeof SIZES)[number];

export interface Screen {
  width: number;
  height: number;
}

const SCREENS: Readonly<Record<Exclude<PreviewSize, 'CUSTOM'>, Screen>> = {
  DESKTOP: { width: 1280, height: 800 },
  TABLET: { width: 820, height: 1080 },
  MOBILE: { width: 390, height: 844 },
};

export const SCREEN_LIMITS = { min: 240, max: 3840 } as const;

const within = (pixels: number): number => Math.min(SCREEN_LIMITS.max, Math.max(SCREEN_LIMITS.min, Math.round(pixels) || SCREEN_LIMITS.min));

/** The screen of a size; a custom one is kept to what a screen can be. */
export const screenOf = (size: PreviewSize, custom: Screen): Screen => (size === 'CUSTOM' ? { width: within(custom.width), height: within(custom.height) } : SCREENS[size]);

export const FIRST_CUSTOM: Screen = { width: 1024, height: 768 };

/** How much smaller a screen is drawn to fit the room there is: never larger than it is. */
export const scaleFor = (screen: Screen, room: number): number => (room > 0 ? Math.min(1, room / screen.width) : 1);
