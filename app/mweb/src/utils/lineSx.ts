/**
 * The two halves of a "label … value" line that has to survive a narrow screen
 * and a large font: the label wraps, and the value is styled by what it is.
 */

/** An amount, a date, a count: one line, never squeezed by its label. */
export const AMOUNT_SX = { flexShrink: 0, whiteSpace: 'nowrap', textAlign: 'right' } as const;

/** An email, an id, an address: wraps inside its own column instead of running off the card. */
export const LONG_VALUE_SX = { minWidth: 0, textAlign: 'right', overflowWrap: 'anywhere' } as const;
