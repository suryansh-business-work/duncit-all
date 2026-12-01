import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useTranslation } from '@duncit/app-settings';
import { CAMPAIGN_REGISTRY_MAP, defOf, MAIN_SITE, OCCASION_REGISTRY_MAP } from '../../../../__tests__/mocks/website-experience.mock';
import { newComponent } from '../values';
import type { ComponentValues, FieldDef, FieldValues } from '../types';
import { componentProblems, componentSchema, fieldSchema, isLink, isPagePattern, LIMITS, overrideProblems, pageProblems, wholeNumber } from './component.types';

const translator = () => renderHook(() => useTranslation()).result.current.t;
const make = (type: string, values: FieldValues = {}, over: Partial<ComponentValues> = {}): ComponentValues => {
  const component = newComponent(defOf(type), [MAIN_SITE]);
  return { ...component, values: { ...component.values, ...values }, ...over };
};
const rules = (complete: boolean) => ({ registry: new Map([...CAMPAIGN_REGISTRY_MAP, ...OCCASION_REGISTRY_MAP]), complete });
/** What is wrong with it, as `path: message`. */
const wrong = (component: ComponentValues, complete = true) => componentProblems(component, rules(complete), translator()).map(({ path, message }) => `${path.join('.')}: ${message}`);
const fieldOf = (type: string, key: string) => defOf(type).fields.find((field) => field.key === key) as FieldDef;
const accepts = (field: FieldDef, value: unknown) => fieldSchema(field, translator()).safeParse(value).success;

describe('a component’s values', () => {
  it('asks for what the registry needs, and only before visitors see it', () => {
    expect(wrong(make('ANNOUNCEMENT_BAR'))).toEqual(['values.heading: This is needed.']);
    expect(wrong(make('ANNOUNCEMENT_BAR'), false)).toEqual([]);
    expect(wrong(make('ANNOUNCEMENT_BAR', { heading: 'Hi' }))).toEqual([]);
  });

  it('asks for a value only while the one it depends on calls for it', () => {
    expect(wrong(make('ANNOUNCEMENT_BAR', { heading: 'Hi', theme: 'CUSTOM' }))).toEqual(['values.background_color: This is needed.', 'values.text_color: This is needed.']);
    expect(wrong(make('HERO_BANNER', { heading: 'Hi', show_countdown: true }))).toEqual(['values.countdown_to: This is needed.']);
  });

  it('holds words to the registry’s length, in a draft too', () => {
    expect(wrong(make('ANNOUNCEMENT_BAR', { heading: 'x'.repeat(91) }), false)).toEqual(['values.heading: Keep it under 90 characters.']);
    expect(wrong(make('ANNOUNCEMENT_BAR', { heading: 'x'.repeat(90) }), false)).toEqual([]);
  });

  it('refuses a value that is hidden nowhere: what is not asked for is not looked at', () => {
    expect(wrong(make('ANNOUNCEMENT_BAR', { heading: 'Hi', background_color: 'nonsense' }))).toEqual([]);
  });

  it('needs words that can be read on their own background', () => {
    const custom = { heading: 'Hi', theme: 'CUSTOM', background_color: '#FFFFFF', text_color: '#EEEEEE' };
    expect(wrong(make('ANNOUNCEMENT_BAR', custom))).toEqual([expect.stringContaining('values.text_color: It cannot be read on the background (1.')]);
    expect(wrong(make('ANNOUNCEMENT_BAR', custom), false)).toEqual([]);
    expect(wrong(make('ANNOUNCEMENT_BAR', { ...custom, text_color: '#111111' }))).toEqual([]);
  });

  it('needs a form that can be answered, for what its answers become', () => {
    const form = (lead_type: string, form_fields: string[]) => wrong(make('LEAD_FORM', { heading: 'Hi', lead_type, form_fields }));
    expect(form('HOST_LEAD', ['CITY'])).toEqual(['values.form_fields: Ask for the email or the phone, or nobody can be answered.']);
    expect(form('GENERAL', ['PHONE'])).toEqual(['values.form_fields: A contact enquiry needs the email.']);
    expect(form('VENUE_LEAD', ['EMAIL', 'CITY'])).toEqual(['values.form_fields: A venue lead needs the city and the address.']);
    expect(form('VENUE_LEAD', ['PHONE', 'CITY', 'ADDRESS'])).toEqual([]);
    expect(form('HOST_LEAD', [])).toEqual(['values.form_fields: This is needed.']);
  });

  it('does not look at the form of a page that shows none', () => {
    const page = { heading: 'Hi', body: 'There', page_slug: 'offer', page_seo_title: 'Offer', page_seo_description: 'An offer', form_fields: [] };
    expect(wrong(make('LANDING_PAGE', page))).toEqual([]);
  });

  it('says where a section is wrong', () => {
    const sections = [{ heading: 'x'.repeat(LIMITS.sectionHeading + 1), body: '', image_url: '' }];
    expect(wrong(make('LANDING_PAGE', { sections }), false)).toEqual(['values.sections.0.heading: Keep it under 90 characters.']);
  });

  it('says nothing about a type it does not know', () => {
    expect(wrong({ ...make('CONFETTI'), type: 'SPARKLER' as never })).toEqual([]);
  });
});

describe('each kind of value', () => {
  it.each([
    ['/contact', true],
    ['#pricing', true],
    ['https://duncit.com/a', true],
    ['mailto:hello@duncit.com', true],
    ['tel:+919999999999', true],
    ['//evil.example', false],
    // A link without encryption.
    ['https://duncit.com'.replace('https', 'http'), false],
    ['javascript:alert(1)', false],
    ['https://', false],
    ['contact', false],
  ])('the link %s is taken: %s', (link, taken) => {
    expect(isLink(link)).toBe(taken);
    expect(accepts(fieldOf('FLOATING_CTA', 'cta_url'), link)).toBe(taken);
  });

  it('is a colour of six digits, a slug, a moment or a number', () => {
    const color = fieldOf('THEME_OVERRIDE', 'light_primary');
    expect([accepts(color, '#F82C2E'), accepts(color, '#fff'), accepts(color, 'red'), accepts(color, '')]).toEqual([true, false, false, true]);
    const slug = fieldOf('LANDING_PAGE', 'page_slug');
    expect([accepts(slug, 'diwali-offer'), accepts(slug, 'Diwali Offer'), accepts(slug, 'a--b')]).toEqual([true, false, false]);
    const moment = fieldOf('COUNTDOWN_BANNER', 'countdown_to');
    expect([accepts(moment, '2026-12-01T10:00:00.000Z'), accepts(moment, 'soon')]).toEqual([true, false]);
    const number: FieldDef = { ...color, type: 'NUMBER', min: 1, max: 5 };
    expect([accepts(number, '3'), accepts(number, '0'), accepts(number, '9'), accepts(number, 'many'), accepts({ ...number, min: null, max: null }, '-40')]).toEqual([true, false, false, false, true]);
  });

  it('is a list no longer than the registry says', () => {
    const colors = fieldOf('CONFETTI', 'colors');
    expect([accepts(colors, ['#F82C2E']), accepts(colors, ['blue']), accepts(colors, Array(7).fill('#F82C2E'))]).toEqual([true, false, false]);
    expect(accepts(fieldOf('FLOATING_ELEMENTS', 'shapes'), Array(6).fill('STAR'))).toBe(false);
    expect(accepts(fieldOf('LEAD_FORM', 'form_fields'), ['EMAIL'])).toBe(true);
    expect(accepts({ ...fieldOf('LANDING_PAGE', 'sections'), max: null }, [])).toBe(true);
  });

  it('is on or off', () => {
    expect([accepts(fieldOf('ANNOUNCEMENT_BAR', 'sticky'), true), accepts(fieldOf('ANNOUNCEMENT_BAR', 'sticky'), 'yes')]).toEqual([true, false]);
  });
});

describe('what differs on one website', () => {
  it('is held to the same rules, under its own place', () => {
    const bar = make('ANNOUNCEMENT_BAR', { heading: 'Hi' }, { site_overrides: [{ site: 'ADS', values: { heading: 'x'.repeat(91) } }] });
    expect(wrong(bar)).toEqual(['site_overrides.0.values.heading: Keep it under 90 characters.']);
    expect(overrideProblems(defOf('ANNOUNCEMENT_BAR'), { cta_url: 'nowhere' }, translator())).toEqual([{ path: ['cta_url'], message: 'Use a path (/contact), an anchor (#pricing) or a full https:// address.' }]);
  });
});

describe('when and how often it shows', () => {
  const popup = (over: Partial<ComponentValues>) => wrong(make('PROMO_POPUP', { heading: 'Hi' }, over));

  it('needs the number its trigger waits for, within the server’s limits', () => {
    expect(popup({ trigger: 'DELAY', delay_seconds: '' })).toEqual(['delay_seconds: A whole number from 1 to 600.']);
    expect(popup({ trigger: 'SCROLL', scroll_percent: '101' })).toEqual(['scroll_percent: A whole number from 1 to 100.']);
    expect(popup({ trigger: 'IMMEDIATE', delay_seconds: '', scroll_percent: '' })).toEqual([]);
  });

  it('needs whole numbers for how often, and how long a closed one stays away', () => {
    expect(popup({ frequency: 'ONCE_PER_PERIOD', frequency_hours: '0' })).toEqual(['frequency_hours: A whole number from 1 to 2160.']);
    expect(popup({ max_views: '1.5' })).toEqual(['max_views: A whole number from 0 to 100.']);
    expect(popup({ dismiss_hours: 'x' })).toEqual(['dismiss_hours: A whole number from 1 to 2160.']);
    expect(popup({ dismissible: false, dismiss_hours: 'x' })).toEqual([]);
  });

  it('does not ask a logo how often it shows', () => {
    expect(wrong(make('LOGO_VARIANT', { logo_light: 'https://cdn.duncit.com/logo.png' }, { max_views: 'x', dismiss_hours: 'x' }))).toEqual([]);
  });

  it('does not ask what is simply in the page for how long to wait', () => {
    expect(wrong(make('LEAD_FORM', { heading: 'Hi' }, { placement: 'INLINE_PRIMARY', trigger: 'DELAY', delay_seconds: '' }))).toEqual([]);
  });

  it('needs a screen to show on', () => {
    expect(popup({ devices: [] })).toEqual(['devices: Pick at least one screen.']);
  });
});

describe('pages', () => {
  it.each([
    ['/about', true],
    ['/blog/*', true],
    ['about', false],
    ['//evil.example', false],
    ['/a b', false],
  ])('%s can be one: %s', (path, can) => expect(isPagePattern(path)).toBe(can));

  it('are paths, and not too many', () => {
    expect(pageProblems('pages', ['/about', 'nowhere'], translator())).toEqual([{ path: ['pages'], message: 'A page starts with /, such as /about or /blog/*.' }]);
    expect(pageProblems('exclude_pages', Array(21).fill('/a'), translator())).toEqual([{ path: ['exclude_pages'], message: 'At most 20.' }]);
    expect(wrong(make('CONFETTI', {}, { pages: ['x'], exclude_pages: ['y'] }))).toHaveLength(2);
  });
});

describe('the schema', () => {
  it('reports each problem on its own field', () => {
    const read = componentSchema(translator(), rules(true)).safeParse(make('ANNOUNCEMENT_BAR', {}, { devices: [] }));
    expect(read.error?.issues.map(({ path }) => path.join('.'))).toEqual(['values.heading', 'devices']);
  });

  it('takes whole numbers within a range as they are typed', () => {
    const schema = wholeNumber(translator(), [0, 10]);
    expect(['0', '10', '', '11', '2.5', 'two'].map((value) => schema.safeParse(value).success)).toEqual([true, true, false, false, false, false]);
  });
});
