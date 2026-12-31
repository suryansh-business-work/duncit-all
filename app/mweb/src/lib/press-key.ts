import type { KeyboardEvent } from 'react';

/** Enter and Space press a card that is a `role="button"` div, as they do a button. */
export const pressOnKey = (press: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  press();
};
