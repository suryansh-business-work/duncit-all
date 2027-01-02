import { useState } from 'react';

/**
 * Keeps the last non-empty value, for a toast that is closing. MUI's Snackbar
 * goes on rendering its children while it fades out, so a message read straight
 * from state turns blank there and leaves its button on screen with no text.
 * `open` still follows the live value; only what is drawn is held.
 *
 * Pass state, not a value rebuilt on every render.
 */
export function useHeldValue<T>(value: T): T {
  const [held, setHeld] = useState(value);
  if (value && value !== held) setHeld(value);
  return value || held;
}
