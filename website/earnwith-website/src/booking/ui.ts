/**
 * The booking's shared control styles, built only from the site's design
 * tokens (global.css @theme), so the island follows the light/dark switch the
 * rest of the page does.
 */
export const FIELD =
  'w-full rounded-2xl border border-line bg-surface px-4 py-3 text-base text-ink placeholder:text-ink-soft focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary aria-[invalid=true]:border-primary-strong';

export const LABEL = 'mb-1.5 block font-head text-sm font-bold text-ink';

export const ERROR = 'mt-1.5 text-sm font-semibold text-primary-strong';

export const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-full bg-primary-fill px-6 py-3 font-head text-base font-extrabold text-on-primary shadow-soft transition hover:bg-primary-dark focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60';

export const GHOST_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-full border border-line px-5 py-3 font-head text-sm font-bold text-ink transition hover:border-primary hover:text-primary-strong focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60';

/** A selectable card: a slot, an option. `aria-pressed`/`aria-checked` drives the picked look. */
export const CHOICE =
  'rounded-2xl border border-line bg-surface px-4 py-3 text-left text-sm font-semibold text-ink transition hover:border-primary focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary aria-pressed:border-primary-fill aria-pressed:bg-primary-light aria-checked:border-primary-fill aria-checked:bg-primary-light disabled:cursor-not-allowed disabled:opacity-40';
