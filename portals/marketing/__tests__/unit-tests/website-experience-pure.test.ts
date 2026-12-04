import { describe, expect, it } from 'vitest';
import { GraphQLError } from 'graphql';
import { CombinedGraphQLErrors } from '@apollo/client/errors';
import { fallbackT } from '@duncit/shell';
import { flattenCatalogue, MARKETING_WEBSITE_BUNDLE, SHELL_BUNDLE } from '@duncit/app-settings';
import { componentDef, isFieldShown as serverShows, layerOf } from '../../../../server/src/modules/crm/marketing/websiteExperience/shared/wx.registry';
import type { WxValues } from '../../../../server/src/modules/crm/marketing/websiteExperience/shared/wx.types';
import { CAMPAIGN_DEFS, defOf, makeCampaign, makeConflict, MAIN_SITE, OCCASION_DEFS, SITES_LIST, ADS_SITE, apiValues, makeCampaignComponent, makeOccasionComponent, CAMPAIGN_REGISTRY_MAP, OCCASION_REGISTRY_MAP } from '../mocks/website-experience.mock';
import { sliceName } from '../../src/pages/website-experience/analytics/slices';
import { entriesByDay, entryKey, runsOn } from '../../src/pages/website-experience/calendar/calendar';
import { COMPONENT_HELP, COMPONENT_LABEL } from '../../src/pages/website-experience/copy/component-copy';
import { FIELD_LABEL, fieldHint, fieldLabel, fieldOptions } from '../../src/pages/website-experience/copy/field-copy';
import { wordOf } from '../../src/pages/website-experience/copy/words';
import { componentNames } from '../../src/pages/website-experience/editor/component-names';
import { conflictsOf, errorCode, formPath, isBlocked, issuesOf, stepOf } from '../../src/pages/website-experience/errors';
import { editRecordPath, mayWorkOnWebsites, newRecordPath, recordPath } from '../../src/pages/website-experience/paths';
import {
  canClose,
  canConvert,
  componentsFor,
  defaultValues,
  emptyOf,
  hasFrequency,
  isFieldShown,
  layerAt,
  overridableFields,
  pageOptions,
  parseJson,
  placementsFor,
  shownFields,
  triggersAt,
} from '../../src/pages/website-experience/registry';
import { campaignComponentsToApi, componentFromApi, componentsFromApi, newComponent, occasionComponentsToApi, placedDefaults, valuesFromApi, valuesToApi } from '../../src/pages/website-experience/values';
import { answered } from '../../src/pages/website-experience/system';
import { renewIn } from '../../src/pages/website-experience/preview/usePreviewLink';
import { readSiteMessage, sendToSite } from '../../src/pages/website-experience/preview/bridge';
import { scaleFor, screenOf } from '../../src/pages/website-experience/preview/sizes';
import type { ComponentValues, FieldDef } from '../../src/pages/website-experience/types';

/** The rules of Website Campaigns and Occasions that draw nothing. */

const ALL_DEFS = [...CAMPAIGN_DEFS, ...OCCASION_DEFS];
const keys = (fields: readonly FieldDef[]) => fields.map(({ key }) => key);

describe('the registry the console is built from', () => {
  it('has a name and a description for every component the server offers', () => {
    const copy = flattenCatalogue(MARKETING_WEBSITE_BUNDLE);
    for (const { type } of ALL_DEFS) {
      expect(copy[COMPONENT_LABEL[type as keyof typeof COMPONENT_LABEL]], type).toBeTruthy();
      expect(copy[COMPONENT_HELP[type as keyof typeof COMPONENT_HELP]], type).toBeTruthy();
    }
    expect(Object.keys(COMPONENT_LABEL)).toHaveLength(ALL_DEFS.length);
  });

  it('has a name for every value a component takes, and for every choice of it', () => {
    const copy = flattenCatalogue(MARKETING_WEBSITE_BUNDLE);
    const t = (key: string) => copy[key] ?? `${key}?`;
    for (const field of ALL_DEFS.flatMap(({ fields }) => fields)) {
      expect(copy[FIELD_LABEL[field.key as keyof typeof FIELD_LABEL]], field.key).toBeTruthy();
      // The apps' own looks name the shared ones: shapes, movement, garlands and washes.
      for (const { label, value } of fieldOptions(t as never, field)) expect(label, `${field.key}.${value}`).not.toBe(value);
    }
  });

  it('agrees with the server about how each component takes space, and so when it may appear', () => {
    for (const def of ALL_DEFS) {
      const server = componentDef(def.type as Parameters<typeof componentDef>[0]);
      for (const placement of def.placements) {
        expect(layerAt(def, placement), `${def.type} in ${placement}`).toBe(layerOf(server, placement));
        const waits = ['FLOATING', 'BLOCKING'].includes(layerOf(server, placement));
        expect([...triggersAt(def, placement)], `${def.type} in ${placement}`).toEqual(waits ? [...server.triggers] : ['IMMEDIATE']);
      }
    }
  });

  it('agrees with the server about what is asked for, however the other values stand', () => {
    const turns: WxValues[] = [{}, { theme: 'CUSTOM' }, { cta_label: 'Go', secondary_cta_label: 'More' }, { show_countdown: true }, { show_countdown: true, countdown_end: 'SHOW_TEXT' }, { show_form: true }, { image_desktop: 'https://cdn.duncit.com/a.png' }];
    for (const def of ALL_DEFS) {
      const server = componentDef(def.type as Parameters<typeof componentDef>[0]);
      for (const values of turns) {
        const asked = server.fields.filter((field) => serverShows(field, values, server.fields)).map(({ key }) => key);
        expect(keys(shownFields(def, values)), `${def.type} with ${JSON.stringify(values)}`).toEqual(asked);
      }
    }
  });

  it('shows a value only while the one it depends on calls for it', () => {
    const bar = defOf('ANNOUNCEMENT_BAR');
    const values = defaultValues(bar);
    expect(keys(shownFields(bar, values))).not.toContain('cta_url');
    expect(keys(shownFields(bar, { ...values, cta_label: 'Go' }))).toContain('cta_url');
    expect(keys(shownFields(bar, values))).not.toContain('background_color');
    expect(keys(shownFields(bar, { ...values, theme: 'CUSTOM' }))).toEqual(expect.arrayContaining(['background_color', 'text_color', 'button_color']));
  });

  it('hides a value with the parent of its parent', () => {
    const hero = defOf('HERO_BANNER');
    const asked = { ...defaultValues(hero), countdown_end: 'SHOW_TEXT' };
    expect(keys(shownFields(hero, asked))).not.toContain('countdown_end_text');
    expect(keys(shownFields(hero, { ...asked, show_countdown: true }))).toContain('countdown_end_text');
  });

  it('starts from the registry’s own values, and from nothing where it has none', () => {
    const form = defOf('LEAD_FORM');
    expect(defaultValues(form)).toMatchObject({ lead_type: 'GENERAL', form_fields: ['EMAIL', 'PHONE', 'CITY'], form_submit_label: 'Send', heading: '', image_desktop: '' });
    expect(emptyOf({ ...form.fields[0], type: 'SECTIONS' })).toEqual([]);
    expect(emptyOf({ ...form.fields[0], type: 'BOOLEAN' })).toBe(false);
  });

  it('reads a depending value whose parent was never set from the parent’s default', () => {
    const bar = defOf('ANNOUNCEMENT_BAR');
    const background = bar.fields.find(({ key }) => key === 'background_color') as FieldDef;
    expect(isFieldShown(background, {}, bar.fields)).toBe(false);
    expect(isFieldShown({ ...background, depends_on_field: 'gone', depends_on_values: ['*'] }, {}, bar.fields)).toBe(false);
  });

  it('lets one website differ in words, pictures, buttons and looks, never in what a form asks', () => {
    const form = defOf('LEAD_FORM');
    const offered = keys(overridableFields(form, defaultValues(form)));
    expect(offered).toEqual(expect.arrayContaining(['heading', 'image_desktop', 'theme']));
    expect(offered).not.toContain('form_fields');
    expect(offered).not.toContain('lead_type');
  });

  it('turns a form into a dialog, and a floating button into a section, by where they are put', () => {
    expect(layerAt(defOf('LEAD_FORM'), 'INLINE_PRIMARY')).toBe('FLOW');
    expect(layerAt(defOf('LEAD_FORM'), 'POPUP')).toBe('BLOCKING');
    expect(layerAt(defOf('OCCASION_CTA'), 'INLINE_SECONDARY')).toBe('FLOW');
    expect(placedDefaults(defOf('LEAD_FORM'), 'POPUP')).toEqual({ placement: 'POPUP', trigger: 'IMMEDIATE', frequency: 'ONCE_PER_SESSION' });
    expect(canClose(defOf('HERO_BANNER'), 'HERO')).toBe(false);
    expect(canClose(defOf('LEAD_FORM'), 'POPUP')).toBe(true);
  });

  it('knows what can be shown less often and what can convert', () => {
    expect(hasFrequency(defOf('CONFETTI'))).toBe(true);
    expect(hasFrequency(defOf('LOGO_VARIANT'))).toBe(false);
    expect(hasFrequency(defOf('LANDING_PAGE'))).toBe(false);
    expect(canConvert(defOf('LEAD_FORM'))).toBe(true);
    expect(canConvert(defOf('CONFETTI'))).toBe(false);
    expect(canConvert(defOf('LANDING_PAGE'))).toBe(false);
  });

  it('offers only the places, and the components, every chosen website has', () => {
    const withoutHero = { ...ADS_SITE, placements: ADS_SITE.placements.filter(({ placement }) => placement !== 'HERO') };
    expect(placementsFor(defOf('VIDEO_BANNER'), [MAIN_SITE])).toEqual(['HERO', 'INLINE_PRIMARY', 'INLINE_SECONDARY']);
    expect(placementsFor(defOf('VIDEO_BANNER'), [MAIN_SITE, withoutHero])).toEqual(['INLINE_PRIMARY', 'INLINE_SECONDARY']);
    const offered = componentsFor(CAMPAIGN_REGISTRY_MAP, [MAIN_SITE, withoutHero]).map(({ type }) => type);
    expect(offered).not.toContain('HERO_BANNER');
    expect(offered).toContain('ANNOUNCEMENT_BAR');
    expect(newComponent(defOf('VIDEO_BANNER'), [withoutHero]).placement).toBe('INLINE_PRIMARY');
    // Nothing fits: it keeps its own first place, and the form says that the website has no such place.
    expect(newComponent(defOf('HERO_BANNER'), [withoutHero]).placement).toBe('HERO');
  });

  it('offers the pages that have the place, each path once', () => {
    expect(pageOptions([MAIN_SITE, ADS_SITE]).map(({ path }) => path)).toEqual(['/', '/about', '/blog/*', '/campaign/*', '/occasion/*']);
    expect(pageOptions([MAIN_SITE], 'HERO').map(({ path }) => path)).toEqual(['/']);
    expect(pageOptions([MAIN_SITE], 'PAGE').map(({ path }) => path)).toEqual(['/campaign/*', '/occasion/*']);
  });

  it('reads JSON the server sent and nothing else', () => {
    expect(parseJson('{"a":1}', null)).toEqual({ a: 1 });
    expect(parseJson('not json', 'fallback')).toBe('fallback');
    expect(parseJson(null, 'fallback')).toBe('fallback');
  });

  it('calls a value the console was not told about by the registry’s own words', () => {
    expect(fieldLabel(fallbackT, { key: 'sparkle', help: 'How much it sparkles.' })).toBe('How much it sparkles.');
    expect(fieldHint(fallbackT, { key: 'sparkle' })).toBeUndefined();
    expect(fieldOptions(fallbackT, { key: 'sparkle', options: ['LOTS'] })).toEqual([{ value: 'LOTS', label: 'LOTS' }]);
    expect(wordOf(fallbackT, COMPONENT_LABEL, 'SPARKLER')).toBe('SPARKLER');
  });
});

describe('values between the API and the form', () => {
  it('reads a saved component, and never hands a null to an input', () => {
    const bar = componentFromApi(makeCampaignComponent(), defOf('ANNOUNCEMENT_BAR'));
    expect(bar.values).toMatchObject({ heading: 'Diwali offer', badge: '', cta_url: '/pods', theme: 'BRAND', sticky: false });
    expect(Object.values(bar.values)).not.toContain(null);
    expect(bar).toMatchObject({ delay_seconds: '5', scroll_percent: '40', frequency_hours: '24', max_views: '0' });
  });

  it('keeps an emptied value empty, and starts a hidden one from its default', () => {
    const form = defOf('LEAD_FORM');
    const values = valuesFromApi(form, apiValues({ heading: 'Host with us', lead_type: 'HOST_LEAD', form_fields: ['EMAIL'] }));
    // It was shown and is not there: somebody took the words away.
    expect(values.form_success_body).toBe('');
    const hero = valuesFromApi(defOf('HERO_BANNER'), apiValues({ heading: 'Hi' }));
    // Not asked for yet: it starts from the registry's choice.
    expect(hero.countdown_end).toBe('HIDE');
  });

  it('sends what is asked for right now, and nothing that is hidden', () => {
    const bar = defOf('ANNOUNCEMENT_BAR');
    const sent = valuesToApi(bar, { ...defaultValues(bar), heading: 'Hi', background_color: 'not a colour' });
    expect(sent).toEqual({ heading: 'Hi', theme: 'BRAND', align: 'CENTER', sticky: false });
  });

  it('says that a default was taken away, and leaves every other empty value out', () => {
    const form = defOf('LEAD_FORM');
    const sent = valuesToApi(form, { ...defaultValues(form), heading: 'Hi', form_success_body: '' });
    expect(sent.form_success_body).toBe('');
    expect(sent).not.toHaveProperty('eyebrow');
  });

  it('keeps the sections of a page without what Apollo adds to them', () => {
    const values = valuesFromApi(defOf('LANDING_PAGE'), apiValues({ heading: 'Hi', sections: [{ __typename: 'WebsiteComponentSection', heading: 'One', body: 'Two', image_url: '' }] }));
    expect(values.sections).toEqual([{ heading: 'One', body: 'Two', image_url: '' }]);
    expect(valuesFromApi(defOf('GREETING_STRIP'), apiValues({ heading: 'Hi', shapes: ['DIYA'] })).shapes).toEqual(['DIYA']);
    // One without any is still one the form can add to.
    expect(valuesFromApi(defOf('LANDING_PAGE'), apiValues({ heading: 'Hi', sections: [] })).sections).toEqual([]);
  });

  it('sends nothing for a value that is not there', () => {
    const bar = defOf('ANNOUNCEMENT_BAR');
    const sent = valuesToApi(bar, { heading: 'Hi', badge: null });
    expect(sent).toEqual({ heading: 'Hi' });
  });

  it('sends how far down the page a component waits for, only when it waits for that', () => {
    const popup = { ...newComponent(defOf('PROMO_POPUP'), [MAIN_SITE]), trigger: 'SCROLL' as const, scroll_percent: '60' };
    const [input] = campaignComponentsToApi([popup], CAMPAIGN_REGISTRY_MAP, ['MAIN']);
    expect(input).toMatchObject({ trigger: 'SCROLL', scroll_percent: 60 });
    expect(input).not.toHaveProperty('delay_seconds');
  });

  it('sends the rules a component has where it is, as numbers', () => {
    const popup = { ...newComponent(defOf('PROMO_POPUP'), [MAIN_SITE]), trigger: 'DELAY' as const, delay_seconds: '8', frequency: 'ONCE_PER_PERIOD' as const, frequency_hours: '48', dismissible: false };
    const [input] = campaignComponentsToApi([popup], CAMPAIGN_REGISTRY_MAP, ['MAIN']);
    // A dialog can always be closed, whatever was ticked before it became one.
    expect(input).toMatchObject({ id: popup.id, trigger: 'DELAY', delay_seconds: 8, frequency: 'ONCE_PER_PERIOD', frequency_hours: 48, max_views: 0, dismissible: true, dismiss_hours: 24, suppress_after_conversion: false });
    expect(input).not.toHaveProperty('scroll_percent');
  });

  it('sends no rule a component does not have', () => {
    const logo = newComponent(defOf('LOGO_VARIANT'), [MAIN_SITE]);
    const [input] = occasionComponentsToApi([logo], OCCASION_REGISTRY_MAP, ['MAIN']);
    expect(input).not.toHaveProperty('frequency');
    expect(input).not.toHaveProperty('dismissible');
    expect(input).not.toHaveProperty('suppress_after_conversion');
  });

  it('sends what differs only on the websites it is still on', () => {
    const bar: ComponentValues = { ...newComponent(defOf('ANNOUNCEMENT_BAR'), [MAIN_SITE]), site_overrides: [{ site: 'ADS', values: { heading: 'For advertisers', badge: '' } }, { site: 'MAIN', values: { heading: 'For members' } }] };
    const [input] = campaignComponentsToApi([bar], CAMPAIGN_REGISTRY_MAP, ['MAIN']);
    expect(input.site_overrides).toEqual([{ site: 'MAIN', values: { heading: 'For members' } }]);
    const [both] = campaignComponentsToApi([bar], CAMPAIGN_REGISTRY_MAP, ['MAIN', 'ADS']);
    // An emptied difference is none.
    expect(both.site_overrides).toContainEqual({ site: 'ADS', values: { heading: 'For advertisers' } });
  });

  it('reads the differences of a saved component, and gives a template’s components ids of their own', () => {
    const saved = makeCampaignComponent({ site_overrides: [{ __typename: 'WebsiteComponentOverride', site: 'ADS', values: apiValues({ heading: 'For advertisers' }) }] });
    const [read] = componentsFromApi([saved], CAMPAIGN_REGISTRY_MAP);
    expect(read.site_overrides).toEqual([{ site: 'ADS', values: { heading: 'For advertisers' } }]);
    const [fresh] = componentsFromApi([makeOccasionComponent()], OCCASION_REGISTRY_MAP, () => 'new-id');
    expect(fresh).toMatchObject({ id: 'new-id', suppress_after_conversion: false });
    expect(componentsFromApi([makeOccasionComponent()], CAMPAIGN_REGISTRY_MAP)).toEqual([]);
    expect(campaignComponentsToApi([fresh], CAMPAIGN_REGISTRY_MAP, ['MAIN'])).toEqual([]);
    expect(occasionComponentsToApi([read], OCCASION_REGISTRY_MAP, ['MAIN'])).toEqual([]);
  });
});

describe('what the server refuses', () => {
  const refusal = (extensions: Record<string, unknown>) => new CombinedGraphQLErrors({ errors: [new GraphQLError('No', { extensions })] });

  it('is read by its code, its issues and its conflicts', () => {
    const error = refusal({ code: 'BAD_USER_INPUT', issues: [{ path: 'name', message: 'Short' }] });
    expect(errorCode(error)).toBe('BAD_USER_INPUT');
    expect(issuesOf(error)).toEqual([{ path: 'name', message: 'Short' }]);
    expect(conflictsOf(error)).toEqual([]);
    expect(errorCode(new Error('offline'))).toBe('');
    expect(isBlocked([makeConflict()])).toBe(false);
    expect(isBlocked([makeConflict(), makeConflict({ severity: 'BLOCKING' })])).toBe(true);
  });

  it.each([
    ['components[0].values.heading', 'components.0.values.heading', 'content'],
    ['components[2].site_overrides[1].values.cta_url', 'components.2.site_overrides.1.values.cta_url', 'content'],
    ['components[0].pages[3]', 'components.0.pages', 'placement'],
    ['components[0].placement', 'components.0.placement', 'placement'],
    ['components[0].delay_seconds', 'components.0.delay_seconds', 'rules'],
    ['components', 'components', 'placement'],
    ['exclude_pages[0]', 'exclude_pages', 'placement'],
    ['variants[1].weight', 'variants.1.weight', 'content'],
    ['windows[0].ends_at', 'windows.0.ends_at', 'schedule'],
    ['ends_at', 'ends_at', 'schedule'],
    ['utm_campaign', 'utm_campaign', 'basics'],
    ['goal', 'goal', 'content'],
  ])('%s is the form’s %s, on the step %s', (path, field, step) => {
    expect(formPath(path)).toBe(field);
    expect(stepOf(path)).toBe(step);
  });
});

describe('addresses and seats', () => {
  it('name a record, its editor and a new one from a template', () => {
    expect(recordPath('/campaigns/website', 'a b')).toBe('/campaigns/website/a%20b');
    expect(editRecordPath('/occasions/website', 'o1')).toBe('/occasions/website/o1/edit');
    expect(newRecordPath('/campaigns/website')).toBe('/campaigns/website/new');
    expect(newRecordPath('/campaigns/website', 'city launch')).toBe('/campaigns/website/new?template=city%20launch');
  });

  it.each([
    [['MARKETING_EDITOR'], true],
    [['CITY_ADMIN'], true],
    [['MARKETING_READER'], false],
    [[], false],
  ])('%s works on websites: %s', (roles, may) => expect(mayWorkOnWebsites(roles)).toBe(may));
});

describe('the calendar', () => {
  const day = (moment: string) => moment.slice(0, 10);

  it('shows an entry on every day it runs, its last included', () => {
    const entry = { starts_at: '2026-12-02T10:00:00.000Z', ends_at: '2026-12-04T00:00:00.000Z' };
    expect(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((one) => runsOn(entry, one, day))).toEqual([false, true, true, false]);
    expect(runsOn({ starts_at: '2026-12-02T10:00:00.000Z', ends_at: null }, '2027-05-01', day)).toBe(true);
  });

  it('puts the earliest first, and tells the repeats of one record apart', () => {
    const at = (id: string, name: string, starts_at: string) => ({ id, name, sites: [], status: 'ACTIVE' as const, starts_at, ends_at: null });
    const found = entriesByDay([at('2', 'B', '2026-12-01T10:00:00.000Z'), at('1', 'A', '2026-12-01T10:00:00.000Z'), at('3', 'C', '2026-11-01T10:00:00.000Z')], ['2026-12-01'], day);
    expect(found['2026-12-01'].map(({ id }) => id)).toEqual(['3', '1', '2']);
    expect(entryKey({ id: 'o1', starts_at: '2026' })).not.toBe(entryKey({ id: 'o1', starts_at: '2027' }));
  });
});

describe('what a change answered', () => {
  it('is the record, and a change that answered none was not made', () => {
    const record = makeCampaign();
    expect(answered(fallbackT, { record })).toBe(record);
    for (const nothing of [{ record: null }, null, undefined]) expect(() => answered(fallbackT, nothing)).toThrow();
  });
});

describe('figures by slice', () => {
  const copy = { ...flattenCatalogue(SHELL_BUNDLE), ...flattenCatalogue(MARKETING_WEBSITE_BUNDLE) };
  const t = ((key: string) => copy[key] ?? key) as never;

  it.each([
    ['site', { key: 'ADS', label: 'Duncit Ads (en)' }, 'Duncit Ads'],
    ['device', { key: 'MOBILE', label: 'MOBILE' }, 'Phone'],
    ['component', { key: 'x1', label: 'PROMO_POPUP' }, 'Promotional popup'],
    ['component', { key: 'x1', label: 'Diwali: part 2: PROMO_POPUP' }, 'Diwali: part 2: Promotional popup'],
    ['component', { key: 'CONFETTI', label: '' }, 'Confetti'],
    ['page', { key: 'OTHER', label: 'OTHER' }, 'Other pages'],
    ['page', { key: '/about', label: '/about' }, '/about'],
    ['record', { key: 'c1', label: '' }, 'c1'],
  ] as const)('a %s is called by the console’s own words (%o)', (slice, figure, name) => expect(sliceName(t, slice, figure)).toBe(name));
});

describe('the names of components', () => {
  const t = ((key: string, options?: { vars?: Record<string, string> }) => (key.endsWith('componentNumber') ? `${options?.vars?.name} ${options?.vars?.n}` : key.split('.').at(-1))) as never;

  it('number a type only when there is more than one of it', () => {
    expect(
      componentNames(
        [
          { id: 'a', type: 'CONFETTI' },
          { id: 'b', type: 'FESTIVE_BAR' },
          { id: 'c', type: 'CONFETTI' },
        ],
        t,
      ),
    ).toEqual({ a: 'confetti 1', b: 'festiveBar', c: 'confetti 2' });
  });
});

describe('the preview’s talk with the website', () => {
  const frame = { postMessage: () => undefined } as unknown as Window;
  const say = (data: unknown, over: { origin?: string; source?: unknown } = {}) => ({ origin: 'https://www.duncit.com', source: frame, data, ...over }) as Pick<MessageEvent, 'origin' | 'source' | 'data'>;
  const ready = { source: 'duncit-wx-site', type: 'ready', site: 'MAIN', path: '/', slots: [] };
  const read = (event: Parameters<typeof readSiteMessage>[0], window: Window | null = frame) => readSiteMessage(event, 'https://www.duncit.com', window);

  it('is heard only from the website it was opened on, and from this frame', () => {
    expect(read(say(ready))).toEqual({ type: 'ready' });
    expect(read(say(ready, { origin: 'https://evil.example' }))).toBeNull();
    expect(read(say(ready, { origin: 'https://www.duncit.com.evil.example' }))).toBeNull();
    expect(read(say(ready, { source: {} }))).toBeNull();
    expect(read(say(ready), null)).toBeNull();
  });

  it('is nothing else that a page may post', () => {
    expect(read(say('hello'))).toBeNull();
    expect(read(say(null))).toBeNull();
    expect(read(say({ ...ready, source: 'react-devtools' }))).toBeNull();
    expect(read(say({ ...ready, type: 'navigate' }))).toBeNull();
  });

  it('keeps only the entries that are what they should be', () => {
    const state = { source: 'duncit-wx-site', type: 'state', rendered: [{ component_id: 'a', type: 'CONFETTI', placement: 'OVERLAY' }, { component_id: 4 }, null], hidden: 'none', errors: [{ component_id: 'b', message: 'No picture' }] };
    expect(read(say(state))).toEqual({ type: 'state', rendered: [{ component_id: 'a', type: 'CONFETTI', placement: 'OVERLAY' }], hidden: [], errors: [{ component_id: 'b', message: 'No picture' }] });
  });

  it('is answered to that website alone, under the console’s name', () => {
    const sent: unknown[][] = [];
    sendToSite({ postMessage: (...args: unknown[]) => sent.push(args) } as unknown as Window, 'https://www.duncit.com', { type: 'mode', mode: 'ORIGINAL' });
    expect(sent).toEqual([[{ source: 'duncit-wx-portal', type: 'mode', mode: 'ORIGINAL' }, 'https://www.duncit.com']]);
    expect(() => sendToSite(null, 'https://www.duncit.com', { type: 'mode', mode: 'ORIGINAL' })).not.toThrow();
  });

  it('keeps a screen to what one can be, and draws it smaller rather than larger', () => {
    expect(screenOf('MOBILE', { width: 0, height: 0 })).toEqual({ width: 390, height: 844 });
    expect(screenOf('CUSTOM', { width: 50, height: 99_999 })).toEqual({ width: 240, height: 3840 });
    expect(screenOf('CUSTOM', { width: Number.NaN, height: 700 })).toEqual({ width: 240, height: 700 });
    expect(scaleFor({ width: 1280, height: 800 }, 640)).toBe(0.5);
    expect(scaleFor({ width: 390, height: 844 }, 800)).toBe(1);
    expect(scaleFor({ width: 390, height: 844 }, 0)).toBe(1);
  });

  it('makes its link again a minute before it runs out, and never in a loop', () => {
    const now = Date.parse('2026-12-01T10:00:00.000Z');
    expect(renewIn('2026-12-01T10:20:00.000Z', now)).toBe(19 * 60_000);
    expect(renewIn('2026-12-01T10:00:30.000Z', now)).toBe(5_000);
  });

  it('is of a list of websites that all have pages', () => {
    expect(SITES_LIST.every(({ pages }) => pages.some(({ dynamic }) => !dynamic))).toBe(true);
  });
});
