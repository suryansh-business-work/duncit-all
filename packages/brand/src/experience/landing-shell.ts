/**
 * The built page a campaign or an occasion page is drawn into
 * (ExperienceLanding.astro): a skeleton first, then the page, or words that say
 * why there is none.
 */
export type LandingState = 'loading' | 'ready' | 'missing' | 'error';

/** Shows one state of the shell. A page without a shell has nothing to show. */
export function showLanding(state: LandingState): void {
  for (const part of document.querySelectorAll<HTMLElement>('[data-wx-landing-state]')) part.hidden = part.dataset.wxLandingState !== state;
}

export const hasLanding = (): boolean => document.querySelector('[data-wx-landing-state]') !== null;
