import type { Bag } from './bag';
import { deviceOf } from './visitor';

/**
 * What else stands at the edges of the window: the privacy banner, the site's
 * own floating pill, a campaign's bar. Floating things are lifted above them,
 * and a page's fixed header is moved below a bar at the top, through CSS
 * variables on <html> that are gone again when nothing needs them.
 */

const CONSENT = '.duncit-consent';
const EARN_PILL = '[data-earn-pill]';
const STICKY_BAR = '.wx-sticky';
const PAUSE = '.wx-pause';
const LEFT_CORNER = '.wx-float[data-wx-corner="BOTTOM_LEFT"]';
const OBSTACLES = [CONSENT, EARN_PILL, STICKY_BAR, PAUSE, '.wx-float'].join(',');
const TOP_REGION = '[data-wx-slot="TOP_BAR"] > *, [data-wx-slot="HEADER"] > *';

const VARIABLES = ['--wx-bottom-bar', '--wx-bottom-base', '--wx-bottom-left', '--wx-bottom-right', '--wx-top'] as const;

/** The room between two floating things, in pixels. */
const GAP = 12;

const find = (selector: string): HTMLElement | null => document.querySelector<HTMLElement>(selector);

export const isConsentOpen = (): boolean => find(`${CONSENT}:not([hidden])`) !== null;

const heightOf = (element: HTMLElement | null): number => element?.getBoundingClientRect().height ?? 0;

/** How much of the bottom of the window the open privacy banner takes. */
function consentRoom(): number {
  const banner = find(`${CONSENT}:not([hidden])`);
  return banner ? Math.max(0, globalThis.innerHeight - banner.getBoundingClientRect().top) : 0;
}

const withGap = (height: number): number => (height > 0 ? height + GAP : 0);

function set(name: (typeof VARIABLES)[number], pixels: number): void {
  const { style } = document.documentElement;
  if (pixels > 0) style.setProperty(name, `${pixels}px`);
  else style.removeProperty(name);
}

/**
 * Lifts what floats at the bottom above everything that stands there. On a
 * phone the two corners are one column: what is on the right goes above what is
 * on the left.
 */
export function layoutBottom(): void {
  const consent = consentRoom();
  const base = consent + heightOf(find(STICKY_BAR));
  const pill = withGap(heightOf(find(`${EARN_PILL}.is-visible`)));
  const oneColumn = deviceOf() === 'MOBILE';
  const left = base + withGap(heightOf(find(PAUSE))) + (oneColumn ? pill : 0);
  set('--wx-bottom-bar', consent);
  set('--wx-bottom-base', base);
  set('--wx-bottom-left', left);
  set('--wx-bottom-right', oneColumn ? left + withGap(heightOf(find(LEFT_CORNER))) : base + pill);
}

/** Tells the site's header how much of the top of the window a campaign's bar still takes. */
export function layoutTop(): void {
  const bottoms = [...document.querySelectorAll(TOP_REGION)].map((node) => node.getBoundingClientRect().bottom);
  set('--wx-top', Math.max(0, ...bottoms));
}

function clear(): void {
  const { documentElement } = document;
  for (const name of VARIABLES) documentElement.style.removeProperty(name);
  if (documentElement.getAttribute('style') === '') documentElement.removeAttribute('style');
}

/** Keeps both edges laid out, and calls back whenever what stands there changes. */
export function watchSurroundings(bag: Bag, onChange: () => void): () => void {
  const layout = () => {
    layoutBottom();
    layoutTop();
  };
  const known = new WeakSet<Element>();
  const sizes = new ResizeObserver(layout);
  const changes = new MutationObserver(() => refresh());

  /** New obstacles come and go as children of <body> and of the slots. */
  function refresh(): void {
    for (const node of document.querySelectorAll(`${OBSTACLES},${TOP_REGION}`)) {
      if (known.has(node)) continue;
      known.add(node);
      sizes.observe(node);
      changes.observe(node, { attributes: true, attributeFilter: ['class', 'hidden'] });
    }
    layout();
    onChange();
  }

  changes.observe(document.body, { childList: true });
  bag.on(globalThis, 'scroll', layoutTop, { passive: true });
  bag.on(globalThis, 'resize', layout);
  bag.add(() => {
    changes.disconnect();
    sizes.disconnect();
    clear();
  });
  refresh();
  return refresh;
}
