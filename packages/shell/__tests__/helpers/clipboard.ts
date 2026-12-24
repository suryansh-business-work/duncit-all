import userEvent from '@testing-library/user-event';

/**
 * `userEvent.setup()` swaps `navigator.clipboard` for a stub of its own, so a
 * spy a test put there never hears the copy. This sets the user up, then puts
 * back the clipboard the test chose (or its absence, for a browser without one).
 */
export function setupUser() {
  const clipboard: unknown = navigator.clipboard;
  const user = userEvent.setup();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: clipboard });
  return user;
}
