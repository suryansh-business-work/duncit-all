jest.mock('@config/url-configs', () => ({
  getUrlConfigs: () => Promise.resolve({ websiteUrl: 'https://duncit.com', mwebUrl: 'https://mweb.duncit.com', partnersUrl: 'https://partners-app.duncit.com', adsUrl: 'https://ads.duncit.com', serverUrl: 'https://server.duncit.com' }),
}));

import { contrast, isHex } from '../../shared/wx.color';
import { readText } from '../../shared/wx.content';
import { WxIssues } from '../../shared/wx.errors';
import { linkProblem, tagged } from '../../shared/wx.links';
import { componentDef, defaultValues } from '../../shared/wx.registry';
import { readOverride, readValues } from '../../shared/wx.values';
import type { WxComponentDef, WxComponentType, WxValues } from '../../shared/wx.types';
import { IMAGE, VIDEO, issuesOf } from '../fixtures';

/** What a component may hold, and what is refused with the field named. */

const def = (type: WxComponentType): WxComponentDef => componentDef(type);

async function read(type: WxComponentType, values: Record<string, unknown>) {
  const issues = new WxIssues();
  const kept = await readValues(def(type), { ...defaultValues(def(type)), ...values }, 'values', issues);
  return { kept, wrong: issues.wrong.map((one) => one.path), needed: issues.needed.map((one) => one.path), messages: issues.all.map((one) => one.message) };
}

const BAR = { heading: 'Pods', cta_label: 'Go', cta_url: '/about' };
const FORM = { heading: 'Host', lead_type: 'HOST_LEAD', form_fields: ['EMAIL', 'PHONE'] };
const PAGE = { page_slug: 'host', page_seo_title: 'Host', page_seo_description: 'Host with us', heading: 'Host', body: 'Words' };

describe('readValues', () => {
  it('keeps what a component takes, with what it starts with', async () => {
    const { kept, wrong, needed } = await read('ANNOUNCEMENT_BAR', { ...BAR, heading: '  Pods  ' });
    expect(wrong).toEqual([]);
    expect(needed).toEqual([]);
    expect(kept).toEqual({ heading: 'Pods', cta_label: 'Go', cta_url: '/about', theme: 'BRAND', align: 'CENTER', sticky: false });
  });

  it('refuses a value the component does not take', async () => {
    expect((await read('ANNOUNCEMENT_BAR', { ...BAR, video_url: VIDEO, image_desktop: null })).wrong).toEqual(['values.video_url']);
  });

  it('says what is needed without refusing the draft', async () => {
    const { wrong, needed } = await read('ANNOUNCEMENT_BAR', { heading: '', cta_label: 'Go' });
    expect(wrong).toEqual([]);
    expect(needed).toEqual(['values.heading', 'values.cta_url']);
  });

  it('holds words to their length and to plain text', async () => {
    const { wrong, messages } = await read('ANNOUNCEMENT_BAR', { heading: 'x'.repeat(91), badge: '<b>New</b>' });
    expect(wrong).toEqual(['values.heading', 'values.badge']);
    expect(messages[0]).toContain('At most 90 characters; this has 91.');
    expect(messages[1]).toContain('no HTML');
  });

  it.each(['<script>x</script>', 'a <img src=x>', '</p>', '<!--', '<?php'])('refuses markup: %s', async (heading) => {
    expect((await read('ANNOUNCEMENT_BAR', { heading })).wrong).toEqual(['values.heading']);
  });

  it('a smaller-than sign in a sentence is not markup', async () => {
    expect((await read('ANNOUNCEMENT_BAR', { heading: '3 < 5 people' })).wrong).toEqual([]);
  });

  it('holds a link to its length, and says why one is refused', async () => {
    expect((await read('ANNOUNCEMENT_BAR', { ...BAR, cta_url: `/${'x'.repeat(600)}` })).wrong).toEqual(['values.cta_url']);
    expect((await read('ANNOUNCEMENT_BAR', { ...BAR, cta_url: 'javascript:alert(1)' })).messages).toEqual(['Only https:// addresses are allowed.']);
    expect((await read('ANNOUNCEMENT_BAR', { ...BAR, cta_url: ' ' })).needed).toEqual(['values.cta_url']);
  });

  it('an emptied colour is asked for again', async () => {
    expect((await read('FLOATING_CTA', { cta_label: 'Go', cta_url: '/', theme: 'CUSTOM', background_color: ' ', text_color: '#111111' })).needed).toEqual(['values.background_color']);
  });

  it('reads anything that is not text as empty', async () => {
    expect((await read('ANNOUNCEMENT_BAR', { heading: 7 })).needed).toContain('values.heading');
  });

  it('takes pictures and videos only from the media store', async () => {
    const wrong = async (values: Record<string, unknown>) => (await read('INLINE_BANNER', { heading: 'A', ...values })).wrong;
    expect(await wrong({ image_desktop: IMAGE })).toEqual([]);
    expect(await wrong({ image_desktop: 'https://evil.example/x.png' })).toEqual(['values.image_desktop']);
    expect(await wrong({ image_desktop: VIDEO })).toEqual(['values.image_desktop']);
    expect(await wrong({ image_desktop: '' })).toEqual([]);
    const video = async (values: Record<string, unknown>) => (await read('VIDEO_BANNER', { heading: 'A', video_poster: IMAGE, ...values })).wrong;
    expect(await video({ video_url: VIDEO })).toEqual([]);
    expect(await video({ video_url: IMAGE })).toEqual(['values.video_url']);
    expect(await video({ video_url: 'https://evil.example/x.mp4' })).toEqual(['values.video_url']);
    expect((await read('VIDEO_BANNER', { heading: 'A', video_poster: IMAGE, video_url: '' })).needed).toContain('values.video_url');
  });

  it('a custom look needs its colours, and words that can be read', async () => {
    expect((await read('FLOATING_CTA', { cta_label: 'Go', cta_url: '/', theme: 'CUSTOM' })).needed).toEqual(['values.background_color', 'values.text_color']);
    const poor = await read('FLOATING_CTA', { cta_label: 'Go', cta_url: '/', theme: 'CUSTOM', background_color: '#ffffff', text_color: '#eeeeee' });
    expect(poor.needed).toEqual(['values.text_color']);
    expect(poor.messages[0]).toContain('cannot be read');
    const good = await read('FLOATING_CTA', { cta_label: 'Go', cta_url: '/', theme: 'CUSTOM', background_color: '#ffffff', text_color: '#111111', button_color: '#f82c2e' });
    expect(good.needed).toEqual([]);
    expect(good.kept).toMatchObject({ background_color: '#FFFFFF', button_color: '#F82C2E' });
  });

  it('drops the colours of a look that is not custom', async () => {
    expect((await read('FLOATING_CTA', { cta_label: 'Go', cta_url: '/', theme: 'DARK', background_color: '#ffffff' })).kept).not.toHaveProperty('background_color');
  });

  it('refuses a colour that is not one', async () => {
    expect((await read('FLOATING_CTA', { cta_label: 'Go', cta_url: '/', theme: 'CUSTOM', background_color: 'red', text_color: '#111111' })).wrong).toEqual(['values.background_color']);
    expect((await read('FLOATING_ELEMENTS', { shapes: ['STAR'], colors: ['#fff', '#FFFFFF'] })).wrong).toEqual(['values.colors']);
    expect((await read('FLOATING_ELEMENTS', { shapes: ['STAR'], colors: Array.from({ length: 7 }, () => '#FFFFFF') })).wrong).toEqual(['values.colors']);
    expect((await read('FLOATING_ELEMENTS', { shapes: ['STAR'], colors: 'red' })).kept).not.toHaveProperty('colors');
  });

  it('a page colour keeps the website’s own words readable', async () => {
    const theme = { light_primary: '#B45309', dark_primary: '#FBBF24' };
    expect((await read('THEME_OVERRIDE', { ...theme, light_background: '#111111', dark_background: '#FFFFFF' })).needed).toEqual(['values.light_background', 'values.dark_background']);
    expect((await read('THEME_OVERRIDE', { ...theme, light_background: '#FFF7ED', dark_background: '#15131A' })).needed).toEqual([]);
  });

  it('reads a list once each, and only what it may hold', async () => {
    const { kept } = await read('FLOATING_ELEMENTS', { shapes: ['STAR', 'STAR', 'HEART'] });
    expect(kept.shapes).toEqual(['STAR', 'HEART']);
    expect((await read('FLOATING_ELEMENTS', { shapes: ['UNICORN'] })).wrong).toEqual(['values.shapes']);
    expect((await read('FLOATING_ELEMENTS', { shapes: ['STAR', 'HEART', 'MOON', 'KITE', 'BELL', 'GIFT'] })).wrong).toEqual(['values.shapes']);
    expect((await read('FLOATING_ELEMENTS', { shapes: 'STAR' })).needed).toEqual(['values.shapes']);
  });

  it('refuses a choice that is not offered, and falls back on a blank one', async () => {
    expect((await read('FLOATING_CTA', { cta_label: 'Go', cta_url: '/', position: 'TOP' })).wrong).toEqual(['values.position']);
    expect((await read('FLOATING_CTA', { cta_label: 'Go', cta_url: '/', theme: '' })).kept).not.toHaveProperty('theme');
  });

  it('reads a moment as ISO, and refuses one that is not', async () => {
    const { kept } = await read('COUNTDOWN_BANNER', { heading: 'Ends', countdown_to: '2030-01-01T00:00:00+05:30' });
    expect(kept.countdown_to).toBe('2029-12-31T18:30:00.000Z');
    expect((await read('COUNTDOWN_BANNER', { heading: 'Ends', countdown_to: 'soon' })).wrong).toEqual(['values.countdown_to']);
    expect((await read('COUNTDOWN_BANNER', { heading: 'Ends', countdown_to: ' ' })).needed).toEqual(['values.countdown_to']);
  });

  it('leaves out a countdown that is off', async () => {
    const { kept, needed } = await read('HERO_BANNER', { heading: 'Pods', show_countdown: false, countdown_to: '2030-01-01T00:00:00Z' });
    expect(kept).not.toHaveProperty('countdown_to');
    expect(needed).toEqual([]);
    expect((await read('HERO_BANNER', { heading: 'Pods', show_countdown: true })).needed).toEqual(['values.countdown_to']);
  });

  it('a page address is a slug', async () => {
    expect((await read('LANDING_PAGE', { ...PAGE, page_slug: 'Host-Now' })).kept.page_slug).toBe('host-now');
    const refused = await Promise.all(['host now', 'host--now', '-host', 'a/b'].map((slug) => read('LANDING_PAGE', { ...PAGE, page_slug: slug })));
    expect(refused.map((one) => one.wrong)).toEqual(Array.from({ length: 4 }, () => ['values.page_slug']));
    expect((await read('LANDING_PAGE', { ...PAGE, page_slug: 'a'.repeat(61) })).wrong).toEqual(['values.page_slug']);
    expect((await read('LANDING_PAGE', { ...PAGE, page_slug: ' ' })).needed).toEqual(['values.page_slug']);
  });

  it('reads sections, each with something to show', async () => {
    const { kept } = await read('LANDING_PAGE', { ...PAGE, sections: [{ heading: ' A ', body: 'B' }] });
    expect(kept.sections).toEqual([{ heading: 'A', body: 'B', image_url: '' }]);
    expect((await read('LANDING_PAGE', { ...PAGE, sections: [null] })).needed).toEqual(['values.sections[0]']);
    const bad = await read('LANDING_PAGE', { ...PAGE, sections: [{ heading: 'x'.repeat(91), body: `<b>${'x'.repeat(801)}`, image_url: 'https://evil.example/x.png' }] });
    expect(bad.wrong).toEqual(['values.sections[0].heading', 'values.sections[0].body', 'values.sections[0]', 'values.sections[0].image_url']);
    expect((await read('LANDING_PAGE', { ...PAGE, sections: Array.from({ length: 7 }, () => ({ heading: 'A' })) })).wrong).toEqual(['values.sections']);
    expect((await read('LANDING_PAGE', { ...PAGE, sections: 'x' })).kept).not.toHaveProperty('sections');
  });

  it('a form can be answered, and asks what its lead needs', async () => {
    expect((await read('LEAD_FORM', { ...FORM, form_fields: ['CITY'] })).needed).toEqual(['values.form_fields']);
    expect((await read('LEAD_FORM', { ...FORM, lead_type: 'GENERAL', form_fields: ['PHONE'] })).needed).toEqual(['values.form_fields']);
    expect((await read('LEAD_FORM', { ...FORM, lead_type: 'VENUE_LEAD' })).needed).toEqual(['values.form_fields']);
    expect((await read('LEAD_FORM', { ...FORM, lead_type: 'VENUE_LEAD', form_fields: ['EMAIL', 'CITY', 'ADDRESS'] })).needed).toEqual([]);
  });

  it('a number is a number inside its range', async () => {
    const numbered: WxComponentDef = { ...def('ANNOUNCEMENT_BAR'), fields: [{ key: 'n', type: 'NUMBER', group: 'CONTENT', min: 1, max: 5, help: '' }] };
    const one = (n: unknown) => issuesOf((issues) => readValues(numbered, { n }, 'v', issues));
    expect(await one(3)).toMatchObject({ wrong: [] });
    expect(await one('')).toMatchObject({ wrong: [] });
    expect(await one(0)).toMatchObject({ wrong: ['v.n'], messages: ['At least 1.'] });
    expect(await one(9)).toMatchObject({ wrong: ['v.n'], messages: ['At most 5.'] });
    expect(await one('x')).toMatchObject({ wrong: ['v.n'], messages: ['Must be a number.'] });
    const open: WxComponentDef = { ...numbered, fields: [{ key: 'n', type: 'NUMBER', group: 'CONTENT', help: '' }] };
    expect(await issuesOf((issues) => readValues(open, { n: 1000 }, 'v', issues))).toMatchObject({ wrong: [] });
  });

  it('a field with no limits of its own takes what fits its kind', async () => {
    const free: WxComponentDef = {
      ...def('ANNOUNCEMENT_BAR'),
      fields: [
        { key: 't', type: 'TEXT', group: 'CONTENT', help: '' },
        { key: 'l', type: 'LINK', group: 'ACTION', help: '' },
        { key: 's', type: 'SLUG', group: 'PAGE', help: '' },
        { key: 'c', type: 'COLORS', group: 'EFFECT', help: '' },
        { key: 'e', type: 'ENUM_LIST', group: 'EFFECT', options: ['A'], help: '' },
        { key: 'x', type: 'SECTIONS', group: 'PAGE', help: '' },
      ],
    };
    const issues = new WxIssues();
    const kept = await readValues(free, { t: 'x'.repeat(5000), l: '/a', s: 'a'.repeat(200), c: ['#FFFFFF'], e: ['A'], x: [{ heading: 'A' }] }, 'v', issues);
    expect(issues.all).toEqual([]);
    expect(Object.keys(kept)).toEqual(['t', 'l', 's', 'c', 'e', 'x']);
  });
});

describe('readOverride', () => {
  const base: WxValues = { heading: 'Pods', theme: 'CUSTOM', background_color: '#FFFFFF', text_color: '#111111' };
  const override = async (values: Record<string, unknown>, type: WxComponentType = 'ANNOUNCEMENT_BAR') => {
    const issues = new WxIssues();
    const kept = await readOverride(def(type), values, base, 'o', issues);
    return { kept, wrong: issues.wrong.map((one) => one.path), needed: issues.needed.map((one) => one.path) };
  };

  it('changes words, pictures and buttons', async () => {
    expect(await override({ heading: 'Other', cta_label: null })).toEqual({ kept: { heading: 'Other' }, wrong: [], needed: [] });
  });

  it('drops a value that was emptied, so the component’s own shows', async () => {
    expect((await override({ heading: '' })).kept).toEqual({});
  });

  it('never changes what the component is', async () => {
    expect((await override({ lead_type: 'VENUE_LEAD' }, 'LEAD_FORM')).wrong).toEqual(['o.lead_type']);
    expect((await override({ video_url: VIDEO })).wrong).toEqual(['o.video_url']);
  });

  it('keeps the words readable together with what is not overridden', async () => {
    expect((await override({ text_color: '#FEFEFE' })).needed).toEqual(['o.text_color']);
  });
});

describe('linkProblem', () => {
  it.each(['/contact', '#pricing', '/', '/a?b=c#d', 'tel:+919811122233', 'mailto:hello@duncit.com', 'https://duncit.com/aB3xY9Zq', 'https://mweb.duncit.com/pod/1', 'https://play.google.com/store/apps', 'https://www.instagram.com/duncit'])(
    'takes %s',
    async (link) => expect(await linkProblem(link)).toBeNull()
  );

  it.each([
    ['//evil.example/x', 'full https'],
    [String.raw`/\evil.example`, 'no spaces or backslashes'],
    ['javascript:alert(1)', 'Only https'],
    ['data:text/html,x', 'Only https'],
    ['http://duncit.com', 'Only https'],
    ['https://user:pass@duncit.com', 'user name'],
    ['https://evil.example', 'not allowed here'],
    ['https://duncit.com.evil.example', 'not allowed here'],
    ['https://evilinstagram.com', 'not allowed here'],
    ['contact', 'Use a path'],
    ['/a b', 'no spaces'],
    ['mailto:x', 'Only https'],
  ])('refuses %s', async (link, why) => expect(await linkProblem(link)).toContain(why));
});

describe('tagged', () => {
  const utm = { source: 'duncit_website', medium: 'website_campaign', campaign: 'pods', content: 'bar-a' };

  it('tags a path and a Duncit page', async () => {
    expect(await tagged('/about?x=1#team', utm)).toBe('/about?x=1&utm_source=duncit_website&utm_medium=website_campaign&utm_campaign=pods&utm_content=bar-a#team');
    expect(await tagged('https://mweb.duncit.com/pods', utm)).toContain('utm_campaign=pods');
  });

  it('keeps the tags a link already carries', async () => {
    expect(await tagged('https://mweb.duncit.com/?utm_campaign=other', utm)).toContain('utm_campaign=other');
  });

  it('leaves an anchor, a phone number, another company’s page and an untagged record alone', async () => {
    const alone = ['#pricing', 'tel:+919811122233', 'mailto:a@duncit.com', 'https://www.instagram.com/duncit'];
    expect(await Promise.all(alone.map((link) => tagged(link, utm)))).toEqual(alone);
    expect(await tagged('/about', { ...utm, campaign: '' })).toBe('/about');
  });

  it('leaves out a tag that is empty', async () => {
    expect(await tagged('/', { ...utm, content: '' })).not.toContain('utm_content');
  });
});

describe('colours', () => {
  it('measures contrast the way WCAG does', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#FFFFFF', '#FFFFFF')).toBe(1);
    expect(contrast('#767676', '#FFFFFF')).toBeGreaterThan(4.5);
    expect(contrast('#777777', '#FFFFFF')).toBeLessThan(4.5);
  });

  it('knows a colour from a word', () => {
    expect(isHex('#F82C2E')).toBe(true);
    expect(isHex('#FFF')).toBe(false);
  });
});

describe('readText', () => {
  it('holds words to both ends', async () => {
    expect(await issuesOf((issues) => readText(' ab ', { min: 3, max: 5 }, 'name', issues))).toMatchObject({ wrong: ['name'] });
    expect(await issuesOf((issues) => readText('abcdef', { max: 5 }, 'name', issues))).toMatchObject({ wrong: ['name'] });
    expect(await issuesOf((issues) => readText('<b>x', { max: 50 }, 'name', issues))).toMatchObject({ wrong: ['name'] });
  });
});
