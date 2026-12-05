/**
 * The Home design standard's measurements — the approved redesign mockup
 * (scratchpad redesign/base.css + home.html, 4px grid) in one place, so every
 * screen that adopts the standard spaces itself the same way. Colours never
 * live here: they are theme tokens ($surface, $primary…), so every colour
 * theme and both modes repaint them.
 *
 * - `gutter` — the page's left/right inset; every row pads itself to it.
 * - `section` — between unrelated sections of a screen (the mockup's 20px
 *   above every section title).
 * - `cluster` — between rows that belong together (search → tiles, the two
 *   feature cards), the mockup's 12px.
 * - `inner` — inside a card / between a title and its content.
 * - `tight` — between tiles in a rail, an icon and its label.
 */
export const UI_SPACE = {
  gutter: 16,
  section: 20,
  cluster: 12,
  inner: 12,
  tight: 8,
} as const;

/** Corner radii: tiles 16, cards 20, pills fully round. */
export const UI_RADIUS = {
  tile: 16,
  card: 20,
  pill: 999,
} as const;

/** Motion (ms), the same steps as the web theme's `tokens.motion`: short and
 * decelerating, so a screen feels immediate. */
export const UI_MOTION = {
  fast: 120,
  base: 180,
  slow: 240,
} as const;

/** Control sizes: every tap target is at least 44px. */
export const UI_SIZE = {
  /** The search field and the round filter button. */
  control: 52,
  /** The super-category switch (For You / For Your Pet): compact, still a 44px tap. */
  segmented: 44,
  /** A pill call-to-action inside a card. */
  cta: 40,
  /** A round header action (bell, avatar). */
  iconButton: 44,
  /** A square category tile. */
  tileWidth: 64,
  tileHeight: 72,
  /** The glyph inside a tile. */
  tileGlyph: 26,
  /** The city photo behind the Home header. */
  heroPhotoHeight: 164,
} as const;
