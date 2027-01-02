import { spacing } from '@duncit/auth-tokens';

/**
 * The Home design standard's spacing and shape, in theme units — every screen
 * that adopts the standard reads these instead of its own numbers. Spacing is
 * `theme.spacing` steps (8px); radii are multiples of `shape.borderRadius`
 * (16px), so a theme change rescales them all together. Native twin: the same
 * numbers in px (ui-standard/tokens).
 */
export const UI = {
  /** A tile's corners: 16px. */
  tileRadius: 1,
} as const;

/**
 * Home and the pod page: one more step of air than the rest of the app, all on
 * the 8px grid, but for the page gutter (`spacing.screen`). Native twin: AIRY_SPACE.
 */
export const AIRY = {
  /** The page's left/right inset (`spacing.screen`), in theme units. */
  gutter: spacing.screen / 8,
  /** Between sections (`spacing.sectionGap`), in theme units. */
  section: spacing.sectionGap / 8,
  /** Between the rows of the top group: 24px. */
  cluster: 3,
  /** Between a section's title and its content, and between cards: 16px. */
  title: 2,
  /** A card's corners: 24px. */
  radius: 1.5,
} as const;
