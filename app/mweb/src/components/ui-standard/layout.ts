/**
 * The Home design standard's spacing and shape, in theme units — every screen
 * that adopts the standard reads these instead of its own numbers. Spacing is
 * `theme.spacing` steps (8px); radii are multiples of `shape.borderRadius`
 * (16px), so a theme change rescales them all together. Native twin: the same
 * numbers in px (16 / 20 / 12 / 20 / 16).
 */
export const UI = {
  /** The page gutter: 16px. */
  gutter: 2,
  /** Between sections: 20px — the mockup's space above every section title. */
  sectionGap: 2.5,
  /** Inside a card, between its rows: 12px. */
  innerGap: 1.5,
  /** Between tiles in a rail: 8px. */
  tileGap: 1,
  /** A feature card's corners: 20px. */
  cardRadius: 1.25,
  /** A tile's corners: 16px. */
  tileRadius: 1,
  /** A feature card's padding: 18px top/bottom, 20px sides. */
  cardPadY: 2.25,
  cardPadX: 2.5,
} as const;
