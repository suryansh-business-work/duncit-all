/** What a field drawing an error looks like in the page: MUI's error class, or
 * an input marked invalid. */
const ERROR_SELECTORS = ['[aria-invalid="true"]', '.Mui-error'];
const FOCUSABLE = 'input, textarea, select, button, [role="combobox"], [tabindex]:not([tabindex="-1"])';

/** Long enough for an accordion that an error just opened to lay its fields out. */
export const ERROR_REVEAL_DELAY_MS = 320;

/**
 * Brings the first field drawing an error inside `scopes` into view and puts
 * focus on it (or on its control), so the reader lands where the fix is. DOM
 * order is reading order, so the first match is the one nearest the top.
 */
export function showFirstError(scopes: readonly string[], root: ParentNode = document): boolean {
  const selector = scopes.flatMap((scope) => ERROR_SELECTORS.map((error) => `${scope} ${error}`)).join(', ');
  const target = root.querySelector<HTMLElement>(selector);
  if (!target) return false;
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  target.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  const control = target.matches(FOCUSABLE)
    ? target
    : (target.closest('.MuiFormControl-root, [role="group"], [role="radiogroup"]')?.querySelector<HTMLElement>(FOCUSABLE) ?? null);
  control?.focus({ preventScroll: true });
  return true;
}

/** `showFirstError`, once the errors a refused submit raised are on screen. */
export function showFirstErrorSoon(scopes: readonly string[]): void {
  globalThis.setTimeout(() => showFirstError(scopes), ERROR_REVEAL_DELAY_MS);
}
