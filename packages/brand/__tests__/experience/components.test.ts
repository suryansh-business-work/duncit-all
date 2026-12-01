// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contrast } from '../../src/experience/color';
import { drawOf } from '../../src/experience/components';
import type { WxItem, WxValues } from '../../src/experience/types';
import { $, $$, HOUR, box, change, closeBrowser, image, iso, onScreen, openBrowser, pageNow, seenObservers, settle, stage, visitor, word } from './helpers';

const captcha = vi.hoisted(() => ({
  mountCaptcha: vi.fn(() => () => undefined),
  captchaFieldsFrom: vi.fn(() => ({ captcha_token: 't', captcha_answer: 'a' })),
  reloadCaptcha: vi.fn(),
  showCaptchaFailure: vi.fn(() => false),
}));
vi.mock('@duncit/captcha', () => captcha);

beforeEach(openBrowser);
afterEach(closeBrowser);

/** Draws one component the way the engine does. */
function draw(type: string, placement: WxItem['placement'], values: WxValues, over: Partial<WxItem> = {}) {
  const made = stage(values, { type, placement, ...over });
  const drawing = drawOf({ type, placement });
  if (!drawing) throw new Error(`${type} is not drawn`);
  return { ...made, root: drawing(made.stage) };
}

const BUTTONS = { cta_label: 'Join now', cta_url: 'https://mweb.duncit.com/register', secondary_cta_label: 'More', secondary_cta_url: '/about' };
const PICTURE = { image_desktop: image('wide'), image_mobile: image('phone'), image_alt: 'People dancing' };

const links = () => $$('.wx a').map((anchor) => [anchor.textContent, anchor.getAttribute('href')]);

describe('bars', () => {
  it('announces above the header: badge, line, link and a cross', () => {
    const { root, press, close } = draw('ANNOUNCEMENT_BAR', 'TOP_BAR', { heading: 'Diwali offer', badge: 'New', ...BUTTONS, theme: 'BRAND', align: 'LEFT', sticky: true });
    expect(root?.parentElement).toBe($('[data-wx-slot="TOP_BAR"]'));
    expect(root?.dataset).toMatchObject({ wxTheme: 'BRAND', wxAlign: 'LEFT' });
    expect(root?.dataset.wxSticky).toBe('');
    expect($(`#${root?.getAttribute('aria-labelledby')}`).textContent).toBe('Diwali offer');
    expect($('.wx-badge').textContent).toBe('New');
    $('.wx-bar-link').click();
    expect(press).toHaveBeenCalledWith('https://mweb.duncit.com/register');
    expect($('.wx-close').getAttribute('aria-label')).toBe(word('close'));
    $('.wx-close').click();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('has no cross when the visitor may not close it, and no link without a safe address', () => {
    draw('FESTIVE_BAR', 'TOP_BAR', { heading: 'Happy Holi', cta_label: 'Go', cta_url: 'javascript:alert(1)' }, { dismissible: false });
    expect($$('.wx-close, .wx-bar a')).toHaveLength(0);
    expect($('.wx-bar').dataset).toMatchObject({ wxTheme: 'SITE', wxAlign: 'CENTER' });
  });

  it('counts down in a thin bar at the top, in either system', () => {
    for (const type of ['COUNTDOWN_BANNER', 'OCCASION_COUNTDOWN']) {
      const { root, bag } = draw(type, 'TOP_BAR', { heading: 'Ends soon', countdown_to: iso(HOUR) });
      expect(root?.classList.contains('wx-bar')).toBe(true);
      expect(root?.querySelector('[role="timer"]')).not.toBeNull();
      bag.dispose();
    }
  });

  it('greets between two small marks, which are only decoration', async () => {
    draw('GREETING_STRIP', 'HEADER', { heading: 'Happy Diwali', shapes: ['DIYA', 'NO_SUCH_SHAPE'], colors: ['#FF9933', 'red'] });
    await vi.waitFor(() => expect($$('.wx-strip-marks svg')).toHaveLength(2));
    expect($$('.wx-strip-marks').every((mark) => mark.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect($$('.wx-strip-marks path').map((path) => path.getAttribute('fill'))).toEqual(['#FF9933', '#FF9933']);
    expect($('[data-wx-slot="HEADER"]').contains($('.wx-strip'))).toBe(true);
  });

  it('draws no mark it does not know', async () => {
    const { fail } = draw('GREETING_STRIP', 'FOOTER', { heading: 'Happy', shapes: ['NO_SUCH_SHAPE'] });
    await vi.dynamicImportSettled();
    await settle();
    expect($$('.wx-strip-marks svg')).toHaveLength(0);
    expect(fail).not.toHaveBeenCalled();
  });
});

describe('banners between two sections', () => {
  const BANNER = { eyebrow: 'Offer', heading: 'Two for one', body: 'This week only.', badge: 'New', ...BUTTONS, ...PICTURE, image_position: 'LEFT', theme: 'DARK', align: 'RIGHT' };

  it.each(['INLINE_BANNER', 'SEASONAL_BANNER'])('%s: words, picture and two buttons', (type) => {
    const { root } = draw(type, 'INLINE_SECONDARY', BANNER);
    expect(root?.dataset).toMatchObject({ wxTheme: 'DARK', wxAlign: 'RIGHT', wxMedia: 'LEFT' });
    expect($('.wx-banner h2').textContent).toBe('Two for one');
    expect($('.wx-eyebrow').textContent).toBe('Offer');
    expect($('.wx-body').textContent).toBe('This week only.');
    expect(links()).toEqual([
      ['Join now', 'https://mweb.duncit.com/register'],
      ['More', '/about'],
    ]);
    const img = $<HTMLImageElement>('.wx-banner img');
    expect([img.src, img.alt, img.getAttribute('loading')]).toEqual([image('wide'), 'People dancing', 'lazy']);
    expect($('.wx-banner source').getAttribute('srcset')).toBe(image('phone'));
  });

  it('does without a picture, buttons or anything else that was left out', () => {
    const { root } = draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Plain', image_desktop: 'http://not-https.example/a.png', secondary_cta_label: 'No address' });
    expect(root?.dataset.wxMedia).toBe('NONE');
    expect($$('.wx-banner img, .wx-banner a, .wx-eyebrow, .wx-body, .wx-badge')).toHaveLength(0);
  });

  it('shows the second button alone when the first has nowhere to go', () => {
    draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'One', secondary_cta_label: 'More', secondary_cta_url: '#more' });
    expect(links()).toEqual([['More', '#more']]);
  });

  it('wears its own colours and an ink for its button that reads on them', () => {
    const { root } = draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Own', theme: 'CUSTOM', background_color: '#101010', text_color: '#FAFAFA', button_color: '#FFD166' });
    expect(root?.style.getPropertyValue('--wx-bg')).toBe('#101010');
    expect(root?.style.getPropertyValue('--wx-btn-ink')).toBe('#000000');
    const without = draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Own', theme: 'CUSTOM', background_color: '#FAFAFA', text_color: '#101010' }).root;
    expect(without?.style.getPropertyValue('--wx-btn')).toBe('#101010');
    expect(without?.style.getPropertyValue('--wx-btn-ink')).toBe('#FFFFFF');
    const broken = draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Own', theme: 'CUSTOM', background_color: 'red', text_color: '#101010' }).root;
    expect(broken?.getAttribute('style')).toBeNull();
  });

  it.each(['COUNTDOWN_BANNER', 'OCCASION_COUNTDOWN'])('%s counts down as a banner', (type) => {
    const { root } = draw(type, 'INLINE_PRIMARY', { heading: 'Diwali', body: 'Almost here', countdown_to: iso(90 * 1000) });
    expect(root?.classList.contains('wx-banner')).toBe(true);
    expect(root?.dataset.wxAlign).toBe('CENTER');
    expect($$('.wx-number').map((cell) => cell.textContent)).toEqual(['00', '00', '01', '30']);
  });

  it('OCCASION_CTA is one button in the flow', () => {
    const { press } = draw('OCCASION_CTA', 'INLINE_PRIMARY', { cta_label: 'Send love', cta_url: '/love' });
    $('.wx-inline-cta a').click();
    expect(press).toHaveBeenCalledWith('/love');
  });

  it('GREETING_TEXT is written into the page', () => {
    draw('GREETING_TEXT', 'FOOTER', { heading: 'Happy new year', body: 'From all of us', align: 'RIGHT' });
    expect($('.wx-greeting').textContent).toBe('Happy new yearFrom all of us');
    expect($('.wx-greeting').dataset).toMatchObject({ wxTheme: 'SITE', wxAlign: 'RIGHT' });
  });

  it('SEASONAL_ILLUSTRATION is a figure when it is described and decoration when it is not', () => {
    draw('SEASONAL_ILLUSTRATION', 'INLINE_PRIMARY', PICTURE);
    expect($('.wx-illustration picture').getAttribute('aria-hidden')).toBeNull();
    draw('SEASONAL_ILLUSTRATION', 'INLINE_SECONDARY', { image_desktop: image('lights') });
    expect($('[data-wx-slot="INLINE_SECONDARY"] picture').getAttribute('aria-hidden')).toBe('true');
    expect(() => draw('SEASONAL_ILLUSTRATION', 'FOOTER', { image_desktop: 'nope' })).toThrow('image_desktop');
  });
});

describe('countdowns', () => {
  it('reads as a timer, ticks on the second and never announces itself', () => {
    draw('COUNTDOWN_BANNER', 'INLINE_PRIMARY', { heading: 'Ends', countdown_to: iso(2 * 24 * HOUR + 3 * HOUR + 4 * 60_000 + 5500) });
    const timer = $('[role="timer"]');
    expect(timer.getAttribute('aria-label')).toBe(word('timeLeft'));
    expect(timer.hasAttribute('aria-live')).toBe(false);
    const numbers = () => $$('.wx-number').map((cell) => cell.textContent);
    expect(numbers()).toEqual(['02', '03', '04', '05']);
    vi.advanceTimersByTime(501);
    expect(numbers()).toEqual(['02', '03', '04', '04']);
    vi.advanceTimersByTime(1000);
    expect(numbers()).toEqual(['02', '03', '04', '03']);
  });

  it('asks to go at zero', () => {
    const { end } = draw('COUNTDOWN_BANNER', 'INLINE_PRIMARY', { heading: 'Ends', countdown_to: iso(2000), countdown_end: 'HIDE' });
    vi.advanceTimersByTime(1999);
    expect(end).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(end).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('shows its closing words at zero instead, when it has some', () => {
    const { end } = draw('COUNTDOWN_BANNER', 'INLINE_PRIMARY', { heading: 'Ends', countdown_to: iso(-1), countdown_end: 'SHOW_TEXT', countdown_end_text: 'It has begun' });
    expect($('.wx-timer').textContent).toBe('It has begun');
    expect($('.wx-timer').hasAttribute('role')).toBe(false);
    expect(end).not.toHaveBeenCalled();
  });

  it('can be run out by hand, once', () => {
    const { stage: made, end } = draw('COUNTDOWN_BANNER', 'INLINE_PRIMARY', { heading: 'Ends', countdown_to: iso(HOUR) });
    for (const finish of [...made.endings]) finish();
    expect(end).toHaveBeenCalledTimes(1);
    expect(made.endings.size).toBe(0);
    vi.advanceTimersByTime(2 * HOUR);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('stops with the component it is in', () => {
    const { bag, end } = draw('COUNTDOWN_BANNER', 'INLINE_PRIMARY', { heading: 'Ends', countdown_to: iso(5000) });
    bag.dispose();
    vi.advanceTimersByTime(10_000);
    expect(end).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('the opening banner', () => {
  const HERO = { eyebrow: 'This week', heading: 'Dance with us', body: 'In your city', badge: 'New', ...BUTTONS, ...PICTURE, theme: 'BRAND' };
  const original = () => $('[data-wx-original]');

  it('takes the place of the site’s own at the same height, and gives it back untouched', () => {
    const before = pageNow();
    const own = original().innerHTML;
    box($('[data-wx-anchor="HERO"]'), { top: 100, bottom: 620 });
    box($('[data-wx-anchor="HEADER"]'), { bottom: 180 });
    const { root, bag } = draw('HERO_BANNER', 'HERO', HERO);
    expect(original().hidden).toBe(true);
    expect(original().innerHTML).toBe(own);
    expect(root?.style.getPropertyValue('--wx-hero-height')).toBe('520px');
    expect(root?.style.getPropertyValue('--wx-hero-top')).toBe('80px');
    expect($('.wx-hero h1').textContent).toBe('Dance with us');
    expect($<HTMLImageElement>('.wx-hero img').getAttribute('loading')).toBe('eager');
    bag.dispose();
    expect(pageNow()).toEqual(before);
  });

  it('keeps white on the bright red only when every word on it is heading size', () => {
    expect(draw('HERO_BANNER', 'HERO', HERO).root?.dataset.wxTheme).toBe('BRAND');
    expect(draw('HERO_BANNER', 'HERO', { heading: 'Dance', theme: 'BRAND' }).root?.dataset.wxTheme).toBe('BRAND_LARGE');
  });

  it('copes with a banner that has no height and a page without a header', () => {
    original().replaceChildren();
    $('header').remove();
    const { root } = draw('HERO_BANNER', 'HERO', { heading: 'Dance' });
    expect(root?.style.getPropertyValue('--wx-hero-height')).toBe('0px');
    expect(root?.style.getPropertyValue('--wx-hero-top')).toBe('0px');
  });

  it('refuses a page without the banner it would replace', () => {
    original().remove();
    expect(() => draw('HERO_BANNER', 'HERO', HERO)).toThrow('HERO');
    $('[data-wx-slot="HERO"]').remove();
    expect(() => draw('HERO_BANNER', 'HERO', HERO)).toThrow('HERO');
  });
});

describe('videos', () => {
  const VIDEO = { heading: 'See it', video_url: 'https://ik.imagekit.io/duncit/reel.mp4', video_poster: image('still'), video_transcript: 'Welcome to Duncit.' };
  const player = () => $<HTMLVideoElement>('video');
  const play = () => vi.mocked(HTMLMediaElement.prototype.play);
  const pause = () => vi.mocked(HTMLMediaElement.prototype.pause);

  it('waits for the visitor to press play, and counts that', () => {
    const { interact } = draw('VIDEO_BANNER', 'INLINE_PRIMARY', VIDEO);
    expect([player().controls, player().loop, player().muted, player().preload, player().poster]).toEqual([true, false, false, 'none', image('still')]);
    expect(play()).not.toHaveBeenCalled();
    player().dispatchEvent(new Event('play'));
    expect(interact).toHaveBeenCalledTimes(1);
  });

  it('offers what is said in it, and counts who reads that', () => {
    const { interact } = draw('VIDEO_BANNER', 'INLINE_PRIMARY', VIDEO);
    expect($('.wx-transcript summary').textContent).toBe(word('transcript'));
    expect($('.wx-transcript p').textContent).toBe('Welcome to Duncit.');
    $('.wx-transcript').dispatchEvent(new Event('toggle'));
    expect(interact).toHaveBeenCalled();
  });

  it('loops silently while it is on screen, and stops off it', () => {
    const { bag, interact } = draw('VIDEO_BANNER', 'INLINE_PRIMARY', { ...VIDEO, video_loop: true, video_transcript: '' });
    expect([player().controls, player().loop, player().muted]).toEqual([false, true, true]);
    onScreen(player());
    expect(play()).toHaveBeenCalledTimes(1);
    player().dispatchEvent(new Event('play'));
    expect(interact).not.toHaveBeenCalled();
    pause().mockClear();
    onScreen(player(), false);
    expect(pause()).toHaveBeenCalledTimes(1);
    expect($$('.wx-transcript')).toHaveLength(0);
    bag.dispose();
    expect(seenObservers.every((observer) => !observer.connected)).toBe(true);
  });

  it('lets the visitor stop a loop and start it again', () => {
    const { interact } = draw('VIDEO_BANNER', 'INLINE_PRIMARY', { ...VIDEO, video_loop: true });
    onScreen(player());
    const toggle = $('.wx-video-toggle');
    expect(toggle.getAttribute('aria-label')).toBe(word('pauseVideo'));
    toggle.click();
    expect(toggle.getAttribute('aria-label')).toBe(word('playVideo'));
    expect(pause()).toHaveBeenCalled();
    play().mockClear();
    toggle.click();
    expect(play()).toHaveBeenCalledTimes(1);
    expect(interact).toHaveBeenCalledTimes(2);
  });

  it('keeps its still when the browser will not play', async () => {
    play().mockRejectedValue(new Error('NotAllowedError'));
    draw('VIDEO_BANNER', 'INLINE_PRIMARY', { ...VIDEO, video_loop: true });
    onScreen(player());
    await settle();
    expect(console.warn).toHaveBeenCalledWith('website experience video was not played', expect.any(Error));
  });

  it('never loops for a visitor who asked for less motion', () => {
    visitor.reducedMotion = true;
    draw('VIDEO_BANNER', 'INLINE_PRIMARY', { ...VIDEO, video_loop: true });
    expect([player().controls, player().loop]).toEqual([true, false]);
    expect($$('.wx-video-toggle')).toHaveLength(0);
  });

  it('can be the opening banner', () => {
    const { bag } = draw('VIDEO_BANNER', 'HERO', { ...VIDEO, video_poster: null });
    expect($('.wx-hero video').hasAttribute('poster')).toBe(false);
    bag.dispose();
    expect($$('.wx-hero')).toHaveLength(0);
  });

  it('is refused without a video it may load', () => {
    expect(() => draw('VIDEO_BANNER', 'INLINE_PRIMARY', { ...VIDEO, video_url: 'javascript:1' })).toThrow('video_url');
  });
});

describe('dialogs', () => {
  const dialog = () => $<HTMLDialogElement>('dialog');

  it.each(['PROMO_POPUP', 'EXIT_INTENT_POPUP', 'GREETING_POPUP'])('%s opens as a modal dialog named by its heading', (type) => {
    const { root } = draw(type, 'POPUP', { eyebrow: 'Hello', heading: 'Stay a while', body: 'One more thing', ...BUTTONS, ...PICTURE, size: 'SMALL', countdown_to: iso(HOUR) }, { layer: 'BLOCKING' });
    expect(root).toBe(dialog());
    expect([dialog().open, dialog().getAttribute('aria-modal')]).toEqual([true, 'true']);
    expect($(`#${dialog().getAttribute('aria-labelledby')}`).textContent).toBe('Stay a while');
    expect(dialog().dataset).toMatchObject({ wxSize: 'SMALL', wxAlign: 'CENTER' });
    expect(links()).toHaveLength(2);
  });

  it('TAKEOVER covers the screen and can always be closed', () => {
    const { close } = draw('TAKEOVER', 'POPUP', { heading: 'Launch day', theme: 'BRAND' }, { layer: 'BLOCKING', dismissible: false });
    expect(dialog().classList.contains('wx-takeover')).toBe(true);
    $('.wx-close').click();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape and on a press beside it, not on a press inside', () => {
    const { close } = draw('PROMO_POPUP', 'POPUP', { heading: 'Stay' }, { layer: 'BLOCKING' });
    const escape = new Event('cancel', { cancelable: true });
    dialog().dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
    $('dialog .wx-words').click();
    expect(close).toHaveBeenCalledTimes(1);
    dialog().click();
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('keeps Tab inside, both ways round', () => {
    draw('PROMO_POPUP', 'POPUP', { heading: 'Stay', cta_label: 'Go', cta_url: '/go' }, { layer: 'BLOCKING' });
    const tab = (from: HTMLElement, shiftKey = false, key = 'Tab') => {
      from.focus();
      const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
      from.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const [cross, go] = [$('.wx-close'), $('dialog a')];
    expect(tab(go)).toBe(true);
    expect(document.activeElement).toBe(cross);
    expect(tab(cross, true)).toBe(true);
    expect(document.activeElement).toBe(go);
    expect(tab(cross)).toBe(false);
    expect(tab(go, false, 'Enter')).toBe(false);
  });

  it('gives focus back to where it was, if that is still there', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const first = draw('PROMO_POPUP', 'POPUP', { heading: 'Stay' }, { layer: 'BLOCKING' });
    $('.wx-close').focus();
    first.bag.dispose();
    expect(document.activeElement).toBe(opener);
    expect($$('dialog')).toHaveLength(0);

    const second = draw('PROMO_POPUP', 'POPUP', { heading: 'Stay' }, { layer: 'BLOCKING' });
    opener.remove();
    second.bag.dispose();
    expect(document.activeElement).toBe(document.body);
  });

  it('LEAD_FORM opens over the page when that is its place', () => {
    draw('LEAD_FORM', 'POPUP', { heading: 'Call me', form_fields: ['EMAIL'], form_submit_label: 'Send' }, { layer: 'BLOCKING' });
    expect($('dialog form button[type="submit"]').textContent).toBe('Send');
    expect($$('dialog.wx-form-popup')).toHaveLength(1);
  });
});

describe('floating things', () => {
  it.each(['FLOATING_CTA', 'OCCASION_CTA'])('%s is one labelled button in its corner', (type) => {
    const { root, press } = draw(type, 'FLOATING', { cta_label: 'Get the app', cta_url: '/#download', position: 'BOTTOM_LEFT', theme: 'BRAND' }, { layer: 'FLOATING' });
    expect(root?.parentElement).toBe(document.body);
    expect(root?.dataset.wxCorner).toBe('BOTTOM_LEFT');
    expect(root?.getAttribute('aria-label')).toBe(word('quickLink'));
    $('.wx-float a').click();
    expect(press).toHaveBeenCalledWith('/#download');
  });

  it('is refused when its button leads nowhere', () => {
    expect(() => draw('FLOATING_CTA', 'FLOATING', { cta_label: 'Go', cta_url: 'ftp://x' })).toThrow('cta_url');
  });

  it.each(['SLIDE_IN_CARD', 'CELEBRATION_CARD'])('%s is a small card that can be closed', (type) => {
    const { root, close } = draw(type, 'FLOATING', { eyebrow: 'New', heading: 'Try pods', body: 'Near you', ...PICTURE, cta_label: 'Look', cta_url: '/pods' }, { layer: 'FLOATING' });
    expect(root?.dataset.wxCorner).toBe('BOTTOM_RIGHT');
    expect($(`#${root?.getAttribute('aria-labelledby')}`).textContent).toBe('Try pods');
    $('.wx-card .wx-close').click();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('STICKY_BOTTOM_BAR stays at the bottom and is gone without a trace', () => {
    const before = pageNow();
    const { bag } = draw('STICKY_BOTTOM_BAR', 'STICKY_BOTTOM', { heading: 'Ends tonight', badge: 'Last', cta_label: 'Book', cta_url: '/book', countdown_to: iso(HOUR) }, { layer: 'FLOATING' });
    expect($('.wx-sticky [role="timer"]')).not.toBeNull();
    expect(links()).toEqual([['Book', '/book']]);
    bag.dispose();
    expect(pageNow()).toEqual(before);
  });
});

describe('landing pages', () => {
  const PAGE = {
    page_seo_title: 'Diwali with Duncit',
    eyebrow: 'Offer',
    heading: 'Light up your weekend',
    body: 'Pods in every city.',
    ...BUTTONS,
    ...PICTURE,
    sections: [
      { heading: 'Why', body: 'Because', image_url: image('why') },
      { heading: '', body: 'Only words', image_url: '' },
      { heading: 'Only a heading', body: '', image_url: 'javascript:1' },
    ],
  };
  beforeEach(() => {
    document.title = 'Campaign | Duncit';
    $('main').innerHTML = '<div data-wx-slot="PAGE"></div>';
  });

  it.each(['LANDING_PAGE', 'CELEBRATION_PAGE'])('%s is a page with one h1, its sections and its own title', (type) => {
    const { bag } = draw(type, 'PAGE', PAGE, { layer: 'PAGE' });
    expect($$('h1').map((h1) => h1.textContent)).toEqual(['Light up your weekend']);
    expect($$('.wx-landing-section').map((section) => [section.dataset.wxMedia, section.textContent])).toEqual([
      ['SIDE', 'WhyBecause'],
      ['NONE', 'Only words'],
      ['NONE', 'Only a heading'],
    ]);
    expect($<HTMLImageElement>('.wx-landing-top img').getAttribute('loading')).toBe('eager');
    expect($<HTMLImageElement>('.wx-landing-section img').getAttribute('loading')).toBe('lazy');
    expect($$('form')).toHaveLength(0);
    expect(document.title).toBe('Diwali with Duncit');
    bag.dispose();
    expect(document.title).toBe('Campaign | Duncit');
    expect($('[data-wx-slot="PAGE"]').childElementCount).toBe(0);
  });

  it('asks for a lead only when it is meant to, and counts down when it has something to count to', () => {
    draw('LANDING_PAGE', 'PAGE', { heading: 'Hi', body: 'There', show_form: true, form_fields: ['EMAIL'], form_submit_label: 'Send', countdown_to: iso(HOUR) }, { layer: 'PAGE' });
    expect($$('.wx-landing-form form')).toHaveLength(1);
    expect($$('[role="timer"]')).toHaveLength(1);
    expect($('.wx-landing-top').dataset.wxMedia).toBe('NONE');
    expect(document.title).toBe('Campaign | Duncit');
  });
});

describe('decoration', () => {
  it('HEADER_ARTWORK stands at the sides of the header, behind its links', () => {
    const { bag } = draw('HEADER_ARTWORK', 'HEADER', { image_desktop: image('lamp'), side: 'LEFT' }, { layer: 'DECORATION' });
    const art = $('[data-wx-anchor="HEADER"] .wx-header-art');
    expect(art.dataset.wxSide).toBe('LEFT');
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect($$('.wx-header-art picture')).toHaveLength(2);
    bag.dispose();
    expect($$('.wx-decor')).toHaveLength(0);
    expect(() => draw('HEADER_ARTWORK', 'HEADER', { image_desktop: '' })).toThrow('image_desktop');
  });

  it('BACKGROUND is a wash in its colour, with a picture when it has one', () => {
    const { root } = draw('BACKGROUND', 'OVERLAY', { overlay_style: 'FOG', overlay_color: '#FF9933', image_desktop: image('sky') });
    expect(root?.dataset.wxWash).toBe('FOG');
    expect(root?.style.getPropertyValue('--wx-wash')).toBe('#FF9933');
    expect($<HTMLImageElement>('.wx-background img').alt).toBe('');
    const plain = draw('BACKGROUND', 'OVERLAY', { overlay_color: 'url(evil)' }).root;
    expect(plain?.getAttribute('style')).toBeNull();
    expect(plain?.childElementCount).toBe(0);
  });

  it('FOOTER_DECORATION lies along the footer', () => {
    draw('FOOTER_DECORATION', 'FOOTER', { image_desktop: image('hills') });
    expect($('[data-wx-slot="FOOTER"] .wx-footer-art img').getAttribute('src')).toBe(image('hills'));
    expect(() => draw('FOOTER_DECORATION', 'FOOTER', {})).toThrow('image_desktop');
  });

  it('CORNER_DECORATION sits in the corners it was given', () => {
    draw('CORNER_DECORATION', 'OVERLAY', { image_desktop: image('flower'), corners: ['TOP_LEFT', 'BOTTOM_RIGHT'] });
    expect($$('.wx-corner').map((corner) => corner.dataset.wxCorner)).toEqual(['TOP_LEFT', 'BOTTOM_RIGHT']);
    expect(() => draw('CORNER_DECORATION', 'OVERLAY', { corners: ['TOP_LEFT'] })).toThrow('image_desktop');
  });

  it('HERO_ARTWORK goes onto whichever opening banner is there', () => {
    const first = draw('HERO_ARTWORK', 'HERO', { image_desktop: image('rangoli') }, { layer: 'DECORATION' });
    expect(first.root?.parentElement).toBe($('section[data-wx-anchor="HERO"]'));
    first.bag.dispose();
    draw('HERO_BANNER', 'HERO', { heading: 'Dance' });
    expect(draw('HERO_ARTWORK', 'HERO', { image_desktop: image('rangoli') }).root?.parentElement).toBe($('.wx-hero'));
    expect(() => draw('HERO_ARTWORK', 'HERO', {})).toThrow('image_desktop');
  });

  it('HERO_ARTWORK is refused where there is no opening banner', () => {
    delete $('[data-wx-anchor="HERO"]').dataset.wxAnchor;
    expect(() => draw('HERO_ARTWORK', 'HERO', { image_desktop: image('a') })).toThrow('HERO');
    $('[data-wx-slot="HERO"]').remove();
    expect(() => draw('HERO_ARTWORK', 'HERO', { image_desktop: image('a') })).toThrow('HERO');
  });

  it('FESTIVE_ICONS is a still row, over the banner or above the footer', async () => {
    const { root } = draw('FESTIVE_ICONS', 'FOOTER', { shapes: ['STAR', 'HEART'] });
    await vi.waitFor(() => expect($$('.wx-icons svg')).toHaveLength(9));
    expect(root?.parentElement).toBe($('[data-wx-slot="FOOTER"]'));
    const inHero = draw('FESTIVE_ICONS', 'HERO', { shapes: ['STAR'] }).root;
    expect(inHero?.parentElement).toBe($('[data-wx-anchor="HERO"]'));
  });

  it('OCCASION_BADGE is a readable label at the logo', () => {
    const { root } = draw('OCCASION_BADGE', 'HEADER', { badge: 'Diwali', theme: 'DARK' });
    expect(root?.parentElement).toBe($('[data-wx-anchor="HEADER"]'));
    expect([root?.textContent, root?.getAttribute('aria-hidden'), root?.dataset.wxTheme]).toEqual(['Diwali', null, 'DARK']);
  });
});

describe('the website’s own look', () => {
  const site = (css: string) => {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
  };
  const theme = () => $('#wx-theme').textContent ?? '';

  it('THEME_OVERRIDE sets only what the site defines, for both themes, and goes without a trace', () => {
    site(':root{--color-primary:#ff5757;--color-primary-ink:#c4262a;--color-primary-dark:#c4262a;--color-cream:#faf6f0}');
    const before = pageNow();
    const { root, bag } = draw('THEME_OVERRIDE', 'OVERLAY', { light_primary: '#FF9933', dark_primary: '#FFD166', light_background: '#FFF4E0' }, { layer: 'THEME' });
    expect(root).toBeNull();
    expect(theme()).toContain("html:root[data-theme='light']{--color-primary:#FF9933;");
    expect(theme()).toContain('--color-cream:#FFF4E0');
    expect(theme()).toContain("html:root[data-theme='dark']{--color-primary:#FFD166;");
    expect(theme()).toContain('--wx-on-primary:#000000');
    expect(theme()).not.toContain('--color-primary-strong');
    expect(theme().match(/--color-cream/g)).toHaveLength(1);
    expect(theme()).toContain("html:root[data-theme='light'] [data-wx-anchor='HERO'],html:root[data-theme='light'] .frame-scope{--color-primary:#FF9933}");
    bag.dispose();
    expect(pageNow()).toEqual(before);
  });

  it('keeps a dark accent readable on the panels that are dark in both themes', () => {
    site(':root{--color-primary:#ff5757}');
    draw('ACCENT_COLORS', 'OVERLAY', { light_primary: '#1B5E20', dark_primary: '#81C784' });
    const onDark = /\.frame-scope\{--color-primary:(#[\dA-F]{6})\}/.exec(theme())?.[1] ?? '';
    expect(onDark).not.toBe('#1B5E20');
    expect(contrast(onDark, '#100E14')).toBeGreaterThanOrEqual(4.5);
  });

  it('ACCENT_COLORS leaves the page colour alone', () => {
    site(':root{--color-primary:#ff5757;--color-cream:#faf6f0}');
    draw('ACCENT_COLORS', 'OVERLAY', { light_primary: '#FF9933', dark_primary: '#FFD166', light_background: '#FFF4E0' });
    expect(theme()).not.toContain('--color-cream');
  });

  it('is refused without both accents, or with one that is not a colour', () => {
    expect(() => draw('THEME_OVERRIDE', 'OVERLAY', { light_primary: '#FF9933' })).toThrow('dark_primary');
    expect(() => draw('ACCENT_COLORS', 'OVERLAY', { light_primary: '#FF9933}body{display:none', dark_primary: '#FFFFFF' })).toThrow('light_primary');
    expect(document.getElementById('wx-theme')).toBeNull();
  });

  it('LOGO_VARIANT takes the logo’s exact place in the header and the footer, and leaves the originals untouched', () => {
    const before = pageNow();
    box($('[data-brand-logo="header"] img'), { width: 120, height: 40 });
    const { root, bag } = draw('LOGO_VARIANT', 'HEADER', { logo_light: image('festive'), logo_dark: image('festive-dark') }, { layer: 'THEME' });
    expect(root).toBeNull();
    const logos = $$('[data-brand-logo="header"] .wx-logo') as HTMLImageElement[];
    expect(logos.map((logo) => [logo.src, logo.alt, logo.dataset.wxMode, logo.style.width, logo.style.height])).toEqual([
      [image('festive'), 'Duncit', 'light', '120px', '40px'],
      [image('festive-dark'), 'Duncit', 'dark', '120px', '40px'],
    ]);
    expect($$('[data-brand-logo="footer"] .wx-logo')[0].getAttribute('alt')).toBe('Duncit');
    expect($('[data-brand-logo="header"] img:not(.wx-logo)').getAttribute('src')).toBe('https://ik.imagekit.io/duncit/logo.png');
    expect($('[data-brand-logo="header"]').dataset.wxLogo).toBe('');
    bag.dispose();
    expect(pageNow()).toEqual(before);
  });

  it('wears one logo in both themes when there is only one, and skips a mark that draws nothing', () => {
    $('[data-brand-logo="footer"]').replaceChildren();
    $('[data-brand-logo="header"] img').removeAttribute('alt');
    draw('LOGO_VARIANT', 'HEADER', { logo_light: image('festive') });
    expect($$('.wx-logo').map((logo) => [logo.dataset.wxMode, logo.getAttribute('alt')])).toEqual([['any', '']]);
    expect($('[data-brand-logo="footer"]').dataset.wxLogo).toBeUndefined();
  });

  it('gives the site its logo back when the new one cannot be fetched, and is refused without one', () => {
    const { fail } = draw('LOGO_VARIANT', 'HEADER', { logo_light: image('festive') });
    $('.wx-logo').dispatchEvent(new Event('error'));
    expect(fail).toHaveBeenCalledWith(expect.any(Error));
    expect(() => draw('LOGO_VARIANT', 'HEADER', { logo_light: '/local.png' })).toThrow('logo_light');
  });
});

describe('making room for something that arrives late', () => {
  const between = () => $('#between');

  it('puts it straight in when nothing has been painted', () => {
    draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Early' });
    expect(between().getAttribute('style')).toBeNull();
  });

  /** Everything below the slot stands 60px lower once something is in it. */
  const growBy = (pixels: number) => {
    vi.spyOn(between(), 'getBoundingClientRect').mockImplementation(() => {
      const top = $('[data-wx-slot="INLINE_PRIMARY"]').childElementCount > 0 ? 300 + pixels : 300;
      return { top, bottom: top + 200, height: 200 } as DOMRect;
    });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top: 240, bottom: 300, height: 60 }) as DOMRect);
  };

  it('holds the page where it was and lets it slide, then puts every inline style back', () => {
    change({ painted: true });
    between().setAttribute('style', 'color: red;');
    const fixed = document.createElement('div');
    fixed.style.position = 'fixed';
    document.body.append(fixed);
    const follows = document.createElement('div');
    follows.dataset.wxFollow = '';
    follows.style.position = 'fixed';
    between().before(follows);
    growBy(60);
    draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Late' });
    expect(between().style.transform).toBe('translateY(-60px)');
    expect(follows.style.transform).toBe('translateY(-60px)');
    expect(fixed.style.transform).toBe('');
    vi.advanceTimersByTime(20);
    expect(between().style.transform).toBe('translateY(0)');
    vi.advanceTimersByTime(400);
    expect(between().getAttribute('style')).toBe('color: red;');
    expect($('footer').getAttribute('style')).toBeNull();
  });

  it('holds only what can be seen: what is below the screen moves at once', () => {
    change({ painted: true });
    growBy(60);
    const below = document.createElement('section');
    between().after(below);
    vi.spyOn(below, 'getBoundingClientRect').mockReturnValue({ top: 4000, bottom: 4200, height: 200 } as DOMRect);
    draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Late' });
    expect(between().style.transform).toBe('translateY(-60px)');
    expect(below.getAttribute('style')).toBeNull();
  });

  it('slides once the first frame has begun, although the browser has reported no paint yet', () => {
    vi.stubGlobal('duncitFirstFrame', true);
    growBy(60);
    draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Late' });
    expect(between().style.transform).toBe('translateY(-60px)');
  });

  it('moves the page once, by both, when two arrive together, and is left as it was', () => {
    change({ painted: true });
    growBy(60);
    const first = draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Late' });
    vi.mocked(between().getBoundingClientRect).mockImplementation(() => {
      const top = 360 + ($('[data-wx-slot="INLINE_PRIMARY"]').childElementCount - 1) * 40;
      return { top, bottom: top + 200, height: 200 } as DOMRect;
    });
    draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Later' });
    expect(between().style.transform).toBe('translateY(-100px)');
    vi.advanceTimersByTime(20);
    expect(between().style.transform).toBe('translateY(0)');
    first.bag.dispose();
    expect(between().style.transform).toBe('translateY(0)');
    vi.advanceTimersByTime(400);
    expect(between().getAttribute('style')).toBeNull();
  });

  it('moves what stands in the slots below, since a slot has no box of its own', () => {
    const strip = draw('GREETING_TEXT', 'HEADER', { heading: 'Happy Diwali' }).root as HTMLElement;
    change({ painted: true });
    vi.spyOn(strip, 'getBoundingClientRect').mockImplementation(() => {
      const top = $('[data-wx-slot="TOP_BAR"]').childElementCount * 44;
      return { top, bottom: top + 40, height: 40 } as DOMRect;
    });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top: 0, bottom: 44, height: 44 }) as DOMRect);
    draw('ANNOUNCEMENT_BAR', 'TOP_BAR', { heading: 'Offer' });
    expect(strip.style.transform).toBe('translateY(-44px)');
    expect($('[data-wx-slot="HEADER"]').getAttribute('style')).toBeNull();
    vi.advanceTimersByTime(400);
    expect(strip.getAttribute('style')).toBeNull();
  });

  it('puts the styles back at once when the component goes while the page still slides', () => {
    change({ painted: true });
    growBy(60);
    const { bag } = draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Late' });
    bag.dispose();
    expect(between().getAttribute('style')).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(between().getAttribute('style')).toBeNull();
  });

  it('does not slide for a visitor who asked for less motion, nor off screen, nor when nothing moved', () => {
    change({ painted: true, reducedMotion: true });
    growBy(60);
    const calm = draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Late' });
    expect(between().getAttribute('style')).toBeNull();
    calm.bag.dispose();

    change({ reducedMotion: false });
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(() => ({ top: 5000, bottom: 5060, height: 60 }) as DOMRect);
    const below = draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Late' });
    expect(between().getAttribute('style')).toBeNull();
    below.bag.dispose();

    growBy(0);
    draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Late' });
    expect(between().getAttribute('style')).toBeNull();
  });

  it('does not slide for a page of its own, which takes the place of its skeleton', () => {
    change({ painted: true });
    between().insertAdjacentHTML('beforebegin', '<div data-wx-slot="PAGE"></div>');
    growBy(60);
    draw('LANDING_PAGE', 'PAGE', { heading: 'Diwali' }, { layer: 'PAGE' });
    expect(between().getAttribute('style')).toBeNull();
  });

  it('refuses a place the page does not have', () => {
    $('[data-wx-slot="INLINE_PRIMARY"]').remove();
    expect(() => draw('INLINE_BANNER', 'INLINE_PRIMARY', { heading: 'Nowhere' })).toThrow('INLINE_PRIMARY');
  });
});

describe('the list of components', () => {
  it('draws every component of both systems and nothing it does not know', () => {
    const known = [
      'ANNOUNCEMENT_BAR', 'HERO_BANNER', 'PROMO_POPUP', 'EXIT_INTENT_POPUP', 'FLOATING_CTA', 'INLINE_BANNER', 'COUNTDOWN_BANNER', 'STICKY_BOTTOM_BAR', 'LEAD_FORM',
      'SLIDE_IN_CARD', 'VIDEO_BANNER', 'TAKEOVER', 'LANDING_PAGE', 'GREETING_STRIP', 'FESTIVE_BAR', 'HEADER_GARLAND', 'HEADER_ARTWORK', 'BACKGROUND', 'FOOTER_DECORATION',
      'CORNER_DECORATION', 'CONFETTI', 'FLOATING_ELEMENTS', 'FESTIVE_ICONS', 'SEASONAL_ILLUSTRATION', 'THEME_OVERRIDE', 'ACCENT_COLORS', 'LOGO_VARIANT', 'HERO_ARTWORK',
      'GREETING_TEXT', 'SEASONAL_BANNER', 'OCCASION_BADGE', 'GREETING_POPUP', 'CELEBRATION_CARD', 'OCCASION_COUNTDOWN', 'OCCASION_CTA', 'CELEBRATION_PAGE',
    ];
    expect(known).toHaveLength(13 + 23);
    for (const type of known) expect([type, typeof drawOf({ type, placement: 'INLINE_PRIMARY' })]).toEqual([type, 'function']);
    for (const type of ['constructor', 'toString', 'NEW_IN_A_NEWER_SERVER']) expect(drawOf({ type, placement: 'INLINE_PRIMARY' })).toBeUndefined();
  });
});
