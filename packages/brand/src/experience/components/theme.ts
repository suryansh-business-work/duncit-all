import { FRAME, PAGE, WHITE, onColor, readableShade } from '../color';
import { el } from '../el';
import { image } from '../parts/picture';
import { safeColor, safeMedia } from '../safe';
import type { Draw, Stage } from '../stage';

const MODES = ['light', 'dark'] as const;
type Mode = (typeof MODES)[number];

/**
 * Strong enough to win over a site's own rule for its dark theme, wherever the
 * sites put theirs.
 */
const selectorOf = (mode: Mode): string => `html:root[data-theme='${mode}']`;

/** The accent and everything the sites derive from it, each readable where the sites use it. */
function accentOf(primary: string, page: string): Readonly<Record<string, string>> {
  const onPage = readableShade(primary, page);
  const underWhite = readableShade(primary, WHITE);
  return {
    '--color-primary': primary,
    '--color-primary-ink': onPage,
    '--color-primary-strong': onPage,
    '--color-primary-dark': underWhite,
    '--color-primary-fill': underWhite,
    '--color-primary-light': `color-mix(in srgb, ${primary} 18%, transparent)`,
  };
}

/** Only what this website defines is overridden: a name it does not use stays unset. */
const isDefined = (name: string): boolean => globalThis.getComputedStyle(document.documentElement).getPropertyValue(name).trim() !== '';

function rule(selector: string, variables: Readonly<Record<string, string>>): string {
  const body = Object.entries(variables).map(([name, value]) => `${name}:${value}`);
  return `${selector}{${body.join(';')}}`;
}

/** The sites also write in the accent on panels that are dark in both themes. */
const framesIn = (mode: Mode): string => ["[data-wx-anchor='HERO']", '.frame-scope'].map((panel) => `${selectorOf(mode)} ${panel}`).join(',');

function primaryOf(stage: Stage, mode: Mode): string {
  const primary = safeColor(stage.values[`${mode}_primary`]);
  if (!primary) throw new Error(`${mode}_primary`);
  return primary;
}

function colorsOf(stage: Stage, mode: Mode, withPage: boolean): Readonly<Record<string, string>> {
  const primary = primaryOf(stage, mode);
  const page = withPage ? safeColor(stage.values[`${mode}_background`]) : null;
  const wanted = { ...accentOf(primary, page ?? PAGE[mode]), ...(page ? { '--color-cream': page } : {}) };
  const used = Object.entries(wanted).filter(([name]) => isDefined(name));
  return { ...Object.fromEntries(used), '--wx-on-primary': onColor(primary) };
}

function override(stage: Stage, withPage: boolean): null {
  const rules = MODES.flatMap((mode) => [
    rule(selectorOf(mode), colorsOf(stage, mode, withPage)),
    rule(framesIn(mode), { '--color-primary': readableShade(primaryOf(stage, mode), FRAME) }),
  ]);
  const style = el('style', { id: 'wx-theme' });
  style.textContent = rules.join('');
  document.head.append(stage.bag.node(style));
  return null;
}

/** The website's accent and page colours for as long as the occasion lasts. */
export const themeOverride: Draw = (stage) => override(stage, true);

/** Only the accent. */
export const accentColors: Draw = (stage) => override(stage, false);

/** Puts the occasion's logo where one of the site's stands, at exactly its size. */
function swapLogo(stage: Stage, mark: HTMLElement): void {
  const usual = mark.querySelector<HTMLElement>('img, .duncit-wordmark');
  if (!usual) return;
  const { width, height } = usual.getBoundingClientRect();
  const name = usual.getAttribute('alt') ?? usual.dataset.name ?? '';
  const versions = [
    { src: stage.values.logo_light, mode: safeMedia(stage.values.logo_dark) ? 'light' : 'any' },
    { src: stage.values.logo_dark, mode: 'dark' },
  ];
  for (const { src, mode } of versions) {
    const logo = image(src, name, 'wx-logo', true);
    if (!logo) continue;
    logo.dataset.wxMode = mode;
    if (height > 0) logo.style.height = `${height}px`;
    if (width > 0) logo.style.width = `${width}px`;
    // A picture that cannot be fetched would leave the header without a logo.
    stage.bag.on(logo, 'error', () => stage.fail(new Error('logo')));
    mark.append(stage.bag.node(logo));
  }
  mark.dataset.wxLogo = '';
  stage.bag.add(() => {
    delete mark.dataset.wxLogo;
  });
}

/** The logo for this occasion, in the header and the footer. The site's own stays in place, unseen and untouched. */
export const logoVariant: Draw = (stage) => {
  if (!safeMedia(stage.values.logo_light)) throw new Error('logo_light');
  for (const mark of document.querySelectorAll<HTMLElement>('[data-brand-logo]')) swapLogo(stage, mark);
  return null;
};
