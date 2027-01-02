import { spacing } from '@duncit/auth-tokens';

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
  gutter: spacing.screen,
  section: 20,
  cluster: 12,
  inner: 12,
  tight: 8,
} as const;

/**
 * Home and the pod page: one more step of air than the rest of the app, all on
 * the 8px grid.
 *
 * - `gutter` the page's left/right inset (`spacing.screen`, as everywhere).
 * - `section` between sections; `cluster` between rows of the top group.
 * - `title` between a section's title and its content, and between cards.
 */
export const AIRY_SPACE = {
  gutter: spacing.screen,
  section: spacing.sectionGap,
  cluster: 24,
  title: 16,
} as const;

/** A screen-level state (failed, empty, not found): 24px above and below, the
 * page gutter at the sides. */
export const STATE_PAD = { padding: 24, paddingHorizontal: spacing.screen } as const;

/** A pushed page's scrolling content: 8px under its header, the page gutter at
 * the sides and room after the last card. */
export const PAGE_CONTENT = {
  paddingTop: spacing.sm,
  paddingHorizontal: spacing.screen,
  paddingBottom: spacing.xxl,
} as const;

/** The page gutter alone, for a line that sits straight on the page. */
export const SIDE_PAD = { paddingHorizontal: spacing.screen } as const;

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
  /** The search field. */
  control: 56,
  /** A pill call-to-action inside a card. */
  cta: 40,
  /** A round header action (bell, avatar). */
  iconButton: 44,
  /** A category tile: its icon square, and the glyph inside it. */
  tile: 64,
  tileGlyph: 32,
  /** A ticket's date block. */
  dateBlock: 48,
} as const;
