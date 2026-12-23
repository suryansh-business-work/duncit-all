// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { drawOf } from '../../src/experience/components';
import { addPageSlots } from '../../src/experience/page-slots';
import { STYLESHEET } from '../../src/experience/stylesheet';
import type { WxItem, WxValues } from '../../src/experience/types';
import { $, $$, change, closeBrowser, image, openBrowser, stage, word } from './helpers';

beforeEach(openBrowser);
afterEach(closeBrowser);

function draw(type: 'OFFER_STRIP' | 'PAGE_BANNER', placement: WxItem['placement'], values: WxValues, over: Partial<WxItem> = {}) {
  const made = stage(values, { type, placement, kind: 'BANNER', ...over });
  const drawing = drawOf({ type, placement });
  if (!drawing) throw new Error(`${type} is not drawn`);
  return { ...made, root: drawing(made.stage) };
}

const STRIP = {
  track_id: 'TS-ABC234',
  text: 'First 3 months free, 0% commission',
  icon: 'GIFT',
  link_url: 'https://partners.duncit.com/join?utm_campaign=ts-abc234',
  link_label: 'Claim now',
  terms_url: '/policy/offer-terms',
  terms_label: 'T&C apply',
  theme: 'SUNSET',
  animation: 'NONE',
  marquee_speed: 'NORMAL',
  marquee_direction: 'LEFT',
};

describe('page slots for banners', () => {
  const slotNames = () => $$('[data-wx-slot^="PAGE_"]').map((slot) => slot.dataset.wxSlot);

  it('puts one slot at the top, one between the middle sections and one at the end of main', () => {
    const built = '<header></header><main id="main"><section id="a"></section><section id="b"></section><section id="c"></section></main><footer></footer>';
    document.body.innerHTML = built;
    const remove = addPageSlots();
    expect(slotNames()).toEqual(['PAGE_TOP', 'PAGE_MIDDLE', 'PAGE_BOTTOM']);
    expect($('main').firstElementChild?.getAttribute('data-wx-slot')).toBe('PAGE_TOP');
    expect($('main').lastElementChild?.getAttribute('data-wx-slot')).toBe('PAGE_BOTTOM');
    expect($('#c').previousElementSibling?.getAttribute('data-wx-slot')).toBe('PAGE_MIDDLE');
    remove();
    expect(document.body.innerHTML).toBe(built);
  });

  it('follows a lone wrapper down to the sections, and adds the slots only once', () => {
    document.body.innerHTML = '<main><div id="wrap"><section></section><section id="second"></section></div></main>';
    addPageSlots();
    // A second call finds the slots there, adds nothing, and has nothing to undo.
    addPageSlots()();
    expect(slotNames()).toEqual(['PAGE_TOP', 'PAGE_MIDDLE', 'PAGE_BOTTOM']);
    expect($('#second').previousElementSibling?.getAttribute('data-wx-slot')).toBe('PAGE_MIDDLE');
    expect($('#wrap').parentElement?.tagName).toBe('MAIN');
  });

  it('has no middle for a page of one section, and gives up on wrappers nested too deep', () => {
    document.body.innerHTML = '<main><div><div><div><p>One</p></div></div></div></main>';
    addPageSlots();
    expect(slotNames()).toEqual(['PAGE_TOP', 'PAGE_BOTTOM']);
  });

  it('prefers the page main over another one, and does nothing without a main', () => {
    document.body.innerHTML = '<aside><main id="side"></main></aside><main id="main"><p>a</p></main>';
    addPageSlots();
    expect($('#side').children).toHaveLength(0);
    expect($('#main').querySelector('[data-wx-slot="PAGE_TOP"]')).not.toBeNull();
    document.body.innerHTML = '<div></div>';
    addPageSlots()();
    expect(document.body.innerHTML).toBe('<div></div>');
  });
});

describe('offer strip', () => {
  it('says its offer with an icon, its own link and the terms link, and can be closed', () => {
    const { root, press, interact, close } = draw('OFFER_STRIP', 'TOP_BAR', STRIP);
    expect(root?.parentElement).toBe($('[data-wx-slot="TOP_BAR"]'));
    expect(root?.dataset).toMatchObject({ wxTheme: 'SUNSET', wxAnimation: 'NONE', wxTrack: 'TS-ABC234' });
    expect($(`#${root?.getAttribute('aria-labelledby')}`).textContent).toBe(STRIP.text);
    expect($$('.wx-offer-icon')).toHaveLength(1);
    expect($$('.wx-offer a').map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Claim now', STRIP.link_url],
      ['T&C apply', '/policy/offer-terms'],
    ]);
    $('.wx-offer-link').click();
    expect(press).toHaveBeenCalledWith(STRIP.link_url);
    $('.wx-offer-terms').click();
    expect(interact).toHaveBeenCalledTimes(1);
    expect(press).toHaveBeenCalledTimes(1);
    expect($('.wx-close').getAttribute('aria-label')).toBe(word('close'));
    $('.wx-close').click();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('makes the text itself the link when the link has no name, and leaves out what is missing or unsafe', () => {
    const { root, press } = draw('OFFER_STRIP', 'TOP_BAR', { ...STRIP, link_label: '', icon: 'NONE', terms_url: 'javascript:alert(1)' }, { dismissible: false });
    const textLink = $<HTMLAnchorElement>('.wx-offer-textlink');
    expect(textLink.textContent).toBe(STRIP.text);
    expect(root?.getAttribute('aria-labelledby')).toBe(textLink.id);
    textLink.click();
    expect(press).toHaveBeenCalledWith(STRIP.link_url);
    expect($$('.wx-offer-icon, .wx-offer-terms, .wx-close')).toHaveLength(0);
  });

  it('scrolls as a marquee with a hidden second run and a pause button', () => {
    const { root } = draw('OFFER_STRIP', 'TOP_BAR', { ...STRIP, animation: 'MARQUEE', marquee_speed: 'FAST', marquee_direction: 'RIGHT' });
    expect(root?.dataset).toMatchObject({ wxAnimation: 'MARQUEE', wxSpeed: 'FAST', wxDirection: 'RIGHT' });
    const runs = $$('.wx-offer-run');
    expect(runs).toHaveLength(2);
    expect(runs[1].getAttribute('aria-hidden')).toBe('true');
    expect([...runs[1].querySelectorAll('a')].every((a) => a.getAttribute('tabindex') === '-1')).toBe(true);
    expect(runs[1].querySelector('[id]')).toBeNull();
    const pause = $('.wx-offer-pause');
    expect(pause.getAttribute('aria-label')).toBe(word('pauseMotion'));
    pause.click();
    expect(root?.hasAttribute('data-wx-paused')).toBe(true);
    expect(pause.getAttribute('aria-pressed')).toBe('true');
    expect(pause.getAttribute('aria-label')).toBe(word('playMotion'));
    pause.click();
    expect(root?.hasAttribute('data-wx-paused')).toBe(false);
  });

  it('stands still for a visitor who asked for less motion, and falls back on unknown words', () => {
    change({ reducedMotion: true });
    const { root } = draw('OFFER_STRIP', 'TOP_BAR', { ...STRIP, animation: 'MARQUEE', theme: 'NEON', icon: 'NO_SUCH_ICON' });
    expect(root?.dataset).toMatchObject({ wxAnimation: 'NONE', wxTheme: 'BRAND', wxSpeed: 'NORMAL', wxDirection: 'LEFT' });
    expect($$('.wx-offer-run, .wx-offer-pause, .wx-offer-icon')).toHaveLength(1);
  });

  it('stacks: every strip of the top bar is drawn in the order given', () => {
    draw('OFFER_STRIP', 'TOP_BAR', { ...STRIP, text: 'First' });
    draw('OFFER_STRIP', 'TOP_BAR', { ...STRIP, text: 'Second' }, { component_id: 'TS-SECOND' });
    expect($$('[data-wx-slot="TOP_BAR"] .wx-offer-text').map((one) => one.textContent)).toEqual(['First', 'Second']);
  });
});

describe('page banner', () => {
  const PLAIN = { track_id: 'PB-XYZ789', style: 'PLAIN', heading: 'Host with Duncit', body: 'Earn from your events.', link_label: 'Start', link_url: '/host', theme: 'OCEAN' };

  it('is a card with a heading, words and a button, in the place it was given', () => {
    document.body.innerHTML = '<main><section></section><section></section></main>';
    addPageSlots();
    const { root, press } = draw('PAGE_BANNER', 'PAGE_MIDDLE', PLAIN);
    expect(root?.parentElement).toBe($('[data-wx-slot="PAGE_MIDDLE"]'));
    expect(root?.dataset).toMatchObject({ wxTheme: 'OCEAN', wxTrack: 'PB-XYZ789' });
    expect($(`#${root?.getAttribute('aria-labelledby')}`).tagName).toBe('H2');
    expect($('.wx-body').textContent).toBe('Earn from your events.');
    $('.wx-page-banner .wx-btn').click();
    expect(press).toHaveBeenCalledWith('/host');
    expect($$('.wx-page-banner .wx-close')).toHaveLength(1);
  });

  it('has no button without a name for it', () => {
    document.body.innerHTML = '<main><p>a</p></main>';
    addPageSlots();
    draw('PAGE_BANNER', 'PAGE_TOP', { ...PLAIN, link_label: '' }, { dismissible: false });
    expect($$('.wx-page-banner a, .wx-page-banner .wx-close')).toHaveLength(0);
  });

  it('is a picture that is the link, named by its description', () => {
    document.body.innerHTML = '<main><p>a</p></main>';
    addPageSlots();
    const values = { style: 'IMAGE', image_desktop: image('wide'), image_mobile: image('phone'), image_alt: 'Diwali offer', link_url: 'https://duncit.com/offer' };
    const { root, press } = draw('PAGE_BANNER', 'PAGE_BOTTOM', values);
    expect(root?.parentElement).toBe($('[data-wx-slot="PAGE_BOTTOM"]'));
    expect(root?.classList.contains('wx-page-banner-art')).toBe(true);
    expect(root?.getAttribute('aria-label')).toBe('Diwali offer');
    expect($('source').getAttribute('srcset')).toBe(image('phone'));
    $('.wx-page-artlink').click();
    expect(press).toHaveBeenCalledWith('https://duncit.com/offer');
  });

  it('shows a picture with no link as it is, and refuses one with no safe picture', () => {
    document.body.innerHTML = '<main><p>a</p></main>';
    addPageSlots();
    draw('PAGE_BANNER', 'PAGE_TOP', { style: 'IMAGE', image_desktop: image('wide'), image_alt: '' });
    expect($$('.wx-page-artlink')).toHaveLength(0);
    expect($('.wx-page-banner').hasAttribute('aria-label')).toBe(false);
    // A path on the same website opens without rel=noopener.
    draw('PAGE_BANNER', 'PAGE_BOTTOM', { style: 'IMAGE', image_desktop: image('wide'), image_alt: 'Host', link_url: '/host' });
    expect($('.wx-page-artlink').getAttribute('href')).toBe('/host');
    expect($('.wx-page-artlink').hasAttribute('rel')).toBe(false);
    expect(() => draw('PAGE_BANNER', 'PAGE_TOP', { style: 'IMAGE', image_desktop: 'http://not-https.example/a.png' })).toThrow('page banner has no picture');
  });
});

it('styles every banner theme, and keeps the marquee still for less motion', () => {
  for (const theme of ['SUNSET', 'ROYAL', 'OCEAN', 'FOREST', 'GOLD', 'MIDNIGHT', 'SITE']) expect(STYLESHEET).toContain(`.wx-offer[data-wx-theme='${theme}']`);
  expect(STYLESHEET).toMatch(/@media \(prefers-reduced-motion:no-preference\)\{\n\.wx-offer\[data-wx-animation='MARQUEE'\]/);
});
