jest.mock('@config/url-configs', () => ({
  getUrlConfigs: jest.fn().mockResolvedValue({ websiteUrl: 'https://duncit.com', mwebUrl: 'https://mweb.duncit.com', partnersUrl: 'https://partners-app.duncit.com', adsUrl: 'https://ads.duncit.com', serverUrl: 'https://server.duncit.com' }),
}));

import { getUrlConfigs } from '@config/url-configs';
import { campaignTemplate, campaignTemplates, templatesFor } from '../../campaigns/wxCampaign.templates';
import { OCCASION_TYPES, isMovable, isOccasionType } from '../../occasions/wxOccasion.model';
import { OCCASION_TEMPLATES, occasionTemplate } from '../../occasions/wxOccasion.templates';
import { COMPONENT_LIMITS, readComponent, readComponents, readPatterns, triggersAt, type ComponentInput } from '../../shared/wx.component';
import { WxIssues } from '../../shared/wx.errors';
import { componentDef } from '../../shared/wx.registry';
import { matchesPattern, normalizePath, normalizePattern, pageKeyOf, patternsMeet, placementPages, showsOnPath, slotExists } from '../../shared/wx.sites';
import type { WxPlacement, WxSite } from '../../shared/wx.types';
import { bar, landing, leadForm, popup, strip } from '../fixtures';

/** A component as a whole: where it goes, how it shows, what can be closed. */

async function read(input: ComponentInput, sites: WxSite[] = ['MAIN']) {
  const issues = new WxIssues();
  const component = await readComponent(input, sites, 'c', issues);
  return { component, wrong: issues.wrong.map((one) => one.path), messages: issues.all.map((one) => one.message) };
}

describe('readComponent', () => {
  it('fills in what was left out', async () => {
    const { component, wrong } = await read(bar());
    expect(wrong).toEqual([]);
    expect(component).toMatchObject({ enabled: true, placement: 'TOP_BAR', trigger: 'IMMEDIATE', frequency: 'EVERY_VISIT', dismissible: true, dismiss_hours: 24, max_views: 0, devices: ['DESKTOP', 'TABLET', 'MOBILE'] });
    expect(component.id).toMatch(/^[\da-f-]{36}$/);
  });

  it('a dialog waits, shows once a session and can always be closed', async () => {
    const { component } = await read(popup());
    expect(component).toMatchObject({ trigger: 'DELAY', delay_seconds: 5, frequency: 'ONCE_PER_SESSION', dismissible: true });
    expect((await read(popup({ dismissible: false }))).wrong).toEqual(['c.dismissible']);
  });

  it('cannot close what has no way to close', async () => {
    expect((await read({ type: 'HERO_BANNER', dismissible: true, values: { heading: 'A' } })).wrong).toEqual(['c.dismissible']);
  });

  it('keeps the id it is given, and refuses one that is not', async () => {
    expect((await read(bar({ id: 'abc-123' }))).component.id).toBe('abc-123');
    expect((await read(bar({ id: 'a b' }))).wrong).toEqual(['c.id']);
  });

  it('goes only where it can', async () => {
    const { wrong, messages } = await read(bar({ placement: 'FOOTER' }));
    expect(wrong).toEqual(['c.placement']);
    expect(messages[0]).toBe('ANNOUNCEMENT_BAR goes in TOP_BAR.');
  });

  it('shows on pages the websites have, where the place exists', async () => {
    expect((await read(bar({ pages: ['/about', '/blog/*'] }))).wrong).toEqual([]);
    expect((await read(bar({ pages: ['/nowhere'] }))).wrong).toEqual(['c.pages[0]']);
    expect((await read({ type: 'HERO_BANNER', pages: ['/about'], values: { heading: 'A' } })).wrong).toEqual(['c.pages']);
    expect((await read(bar({ pages: ['/about'] }), ['ADS'])).wrong).toEqual(['c.pages[0]']);
    expect((await read(bar({ exclude_pages: ['/nowhere'] }))).wrong).toEqual(['c.exclude_pages[0]']);
  });

  it('shows on devices it supports', async () => {
    const exit: ComponentInput = { type: 'EXIT_INTENT_POPUP', values: { heading: 'Wait' } };
    expect((await read(exit)).component.devices).toEqual(['DESKTOP']);
    expect((await read({ ...exit, devices: ['MOBILE'] })).wrong).toEqual(['c.devices']);
    expect((await read(bar({ devices: [] }))).wrong).toEqual(['c.devices']);
    expect((await read(bar({ devices: ['MOBILE', 'MOBILE'] }))).component.devices).toEqual(['MOBILE']);
  });

  it('what is written into the page simply shows', async () => {
    expect(triggersAt(componentDef('ANNOUNCEMENT_BAR'), 'TOP_BAR')).toEqual(['IMMEDIATE']);
    expect(triggersAt(componentDef('LEAD_FORM'), 'INLINE_PRIMARY')).toEqual(['IMMEDIATE']);
    expect(triggersAt(componentDef('LEAD_FORM'), 'POPUP')).toEqual(['IMMEDIATE', 'DELAY', 'SCROLL']);
    expect((await read(leadForm({ trigger: 'SCROLL' }))).wrong).toEqual(['c.trigger']);
    expect((await read({ type: 'EXIT_INTENT_POPUP', trigger: 'DELAY', values: { heading: 'A' } })).wrong).toEqual(['c.trigger']);
  });

  it('keeps only the numbers its trigger and frequency use', async () => {
    const { component } = await read(popup({ trigger: 'SCROLL', scroll_percent: 60, delay_seconds: 9, frequency: 'ONCE_PER_PERIOD', frequency_hours: 48, max_views: 3 }));
    expect(component).toMatchObject({ scroll_percent: 60, delay_seconds: 0, frequency_hours: 48, max_views: 3 });
    expect((await read(popup({ trigger: 'SCROLL' }))).component.scroll_percent).toBe(40);
    expect((await read(popup({ frequency: 'ONCE_PER_PERIOD' }))).component.frequency_hours).toBe(24);
  });

  it.each([
    [{ trigger: 'DELAY' as const, delay_seconds: 0 }, 'c.delay_seconds'],
    [{ trigger: 'DELAY' as const, delay_seconds: 601 }, 'c.delay_seconds'],
    [{ trigger: 'SCROLL' as const, scroll_percent: 101 }, 'c.scroll_percent'],
    [{ frequency: 'ONCE_PER_PERIOD' as const, frequency_hours: 1.5 }, 'c.frequency_hours'],
    [{ max_views: -1 }, 'c.max_views'],
    [{ dismiss_hours: 0 }, 'c.dismiss_hours'],
  ])('refuses %j', async (over, path) => expect((await read(popup(over))).wrong).toEqual([path]));

  it('differs on one website, once, and only on a chosen one', async () => {
    const good = await read(bar({ site_overrides: [{ site: 'ADS', values: { heading: 'Advertise' } }] }), ['MAIN', 'ADS']);
    expect(good.component.site_overrides).toEqual([{ site: 'ADS', values: { heading: 'Advertise' } }]);
    expect((await read(bar({ site_overrides: [{ site: 'ADS', values: { heading: 'A' } }] }))).wrong).toEqual(['c.site_overrides[0].site']);
    const twice = await read(bar({ site_overrides: [{ site: 'MAIN', values: { heading: 'A' } }, { site: 'MAIN', values: { heading: 'B' } }] }));
    expect(twice.wrong).toEqual(['c.site_overrides[1].site']);
    expect((await read(bar({ site_overrides: [{ site: 'MAIN', values: { heading: '' } }] }))).component.site_overrides).toEqual([]);
  });

  it('stops showing after a conversion only when asked to', async () => {
    expect((await read(leadForm())).component.suppress_after_conversion).toBe(false);
    expect((await read(leadForm({ suppress_after_conversion: true }))).component.suppress_after_conversion).toBe(true);
  });
});

describe('readComponents', () => {
  const all = async (inputs: ComponentInput[]) => {
    const issues = new WxIssues();
    const components = await readComponents(inputs, ['MAIN'], issues);
    return { components, wrong: issues.wrong.map((one) => one.path) };
  };

  it('has room for so many, each with its own id', async () => {
    expect((await all(Array.from({ length: COMPONENT_LIMITS.components + 1 }, () => bar()))).wrong).toEqual(['components']);
    expect((await all([bar({ id: 'same-id' }), bar({ id: 'same-id' })])).wrong).toEqual(['components[1].id']);
  });

  it('has one page of its own', async () => {
    expect((await all([landing('a'), landing('b')])).wrong).toEqual(['components']);
    expect((await all([landing('a'), bar()])).wrong).toEqual([]);
  });

  it('names the component a mistake is in', async () => {
    expect((await all([bar(), strip({ values: { heading: '<b>' } })])).wrong).toEqual(['components[1].values.heading']);
  });
});

describe('pages', () => {
  const patterns = (raw: string[] | null, sites: WxSite[] = ['MAIN']) => {
    const issues = new WxIssues();
    return { list: readPatterns(raw, sites, 'pages', issues), wrong: issues.wrong.map((one) => one.path) };
  };

  it('are compared without a query, a slash at the end or a missing one at the start', () => {
    expect(normalizePath('about/?x=1#y')).toBe('/about');
    expect(normalizePath('')).toBe('/');
    expect(normalizePath('/caf%C3%A9')).toBe('/café');
    expect(normalizePath('/50%')).toBe('/50%');
    expect(normalizePattern('*')).toBe('/*');
    expect(normalizePattern('/blog/*')).toBe('/blog/*');
    expect(normalizePattern('blog/')).toBe('/blog');
    expect(patterns(null).list).toEqual([]);
    expect(patterns(['/about', '/about/']).list).toEqual(['/about']);
  });

  it('have a limit, and a length', () => {
    expect(patterns(Array.from({ length: 21 }, (_one, index) => `/blog/${index}`)).wrong).toEqual(['pages']);
    expect(patterns([`/blog/${'x'.repeat(200)}`]).wrong).toEqual(['pages[0]']);
  });

  it('are not checked before a website is chosen', () => {
    expect(patterns(['/anything'], []).wrong).toEqual([]);
  });

  it('match a pattern by what is under it', () => {
    expect(matchesPattern('/blog/a', '/blog/*')).toBe(true);
    expect(matchesPattern('/blog', '/blog/*')).toBe(false);
    expect(matchesPattern('/blogs/a', '/blog/*')).toBe(false);
    expect(matchesPattern('/anything', '/*')).toBe(true);
    expect(matchesPattern('/about', '/about')).toBe(true);
  });

  it('an exclusion wins', () => {
    expect(showsOnPath('/blog/a', ['/blog/*'], [])).toBe(true);
    expect(showsOnPath('/blog/a', ['/blog/*'], ['/blog/a'])).toBe(false);
    expect(showsOnPath('/about', [], [])).toBe(true);
    expect(showsOnPath('/about', ['/blog/*'], [])).toBe(false);
  });

  it.each([
    ['/about', '/about', true],
    ['/about', '/*', true],
    ['/*', '/about', true],
    ['/blog/*', '/blog/a', true],
    ['/blog/a', '/blog/*', true],
    ['/blog/*', '/blog/a/*', true],
    ['/blog/a/*', '/blog/*', true],
    ['/blog/*', '/help', false],
    ['/help', '/blog/*', false],
    ['/help', '/about', false],
  ])('%s and %s can be one address: %s', (a, b, meet) => expect(patternsMeet(a, b)).toBe(meet));

  it('a slot is where its website has it', () => {
    expect(slotExists('MAIN', 'HERO', '/')).toBe(true);
    expect(slotExists('MAIN', 'HERO', '/about')).toBe(false);
    expect(slotExists('MAIN', 'PAGE', '/campaign/offer')).toBe(true);
    expect(slotExists('MAIN', 'TOP_BAR', '/about')).toBe(true);
    expect(placementPages('MAIN', 'SIDEBAR' as WxPlacement)).toEqual([]);
  });

  it('count under the page they belong to', () => {
    expect(pageKeyOf('MAIN', '/about')).toBe('/about');
    expect(pageKeyOf('MAIN', '/blog/a-post')).toBe('/blog/*');
    expect(pageKeyOf('ADS', '/about')).toBe('OTHER');
  });
});

describe('templates', () => {
  it('of a campaign can be saved as they are, and measure their goal', async () => {
    const templates = await campaignTemplates();
    expect(templates).toHaveLength(23);
    const read = await Promise.all(
      templates.map(async (template) => {
        const issues = new WxIssues();
        const components = await readComponents(template.components, template.sites, issues);
        const measures = components.some((one) => (template.goal === 'LEAD' ? Array.isArray(one.values.form_fields) : typeof one.values.cta_url === 'string'));
        return [template.key, issues.wrong, measures] as const;
      })
    );
    expect(read.filter(([, wrong, measures]) => wrong.length > 0 || !measures)).toEqual([]);
  });

  it('link to this environment, never to another one', async () => {
    const links = (await campaignTemplates()).flatMap((template) => template.components.map((one) => String(one.values.cta_url ?? '')));
    expect(links.filter((link) => link.includes('{'))).toEqual([]);
    expect((await campaignTemplate('venue_kit'))?.components[0].values.cta_url).toBe('https://duncit.com/venue-kit');
    expect((await campaignTemplate('pod_booking'))?.components[0].values.cta_url).toBe('https://mweb.duncit.com');
    expect((await campaignTemplate('earning_opportunities'))?.components[0].values.cta_url).toBe('#');
    jest.mocked(getUrlConfigs).mockResolvedValueOnce({ mwebUrl: 'http://localhost:2003', partnersUrl: '', adsUrl: '', websiteUrl: '' } as never);
    expect((await campaignTemplate('pod_booking'))?.components[0].values.cta_url).toBe('/');
  });

  it.each(OCCASION_TEMPLATES.map((one) => [one.key, one] as const))('occasion template %s is ready but for its dates', async (_key, template) => {
    const issues = new WxIssues();
    const components = await readComponents(template.components, ['MAIN', 'EARNWITH', 'ADS', 'PARTNERS'], issues);
    expect(issues.all).toEqual([]);
    expect(components.filter((one) => one.enabled).map((one) => one.type)).toContain('GREETING_STRIP');
    expect(components.filter((one) => !one.enabled).map((one) => one.type)).toEqual(['FLOATING_ELEMENTS', 'CONFETTI', 'GREETING_POPUP']);
  });

  it('are found by key and by website, and cover every website and every occasion', async () => {
    expect((await campaignTemplate('venue_kit'))?.name).toBe('Venue Kit');
    expect(await campaignTemplate('nope')).toBeNull();
    expect(occasionTemplate('diwali')?.occasion_type).toBe('DIWALI');
    expect(occasionTemplate('nope')).toBeNull();
    const perSite = await Promise.all((['MAIN', 'EARNWITH', 'ADS', 'PARTNERS'] as const).map((site) => templatesFor(site)));
    expect(perSite.map((list) => list.length)).toEqual([8, 6, 5, 6]);
    expect(await templatesFor(null)).toHaveLength(23);
    const covered = new Set<string>(OCCASION_TEMPLATES.map((one) => one.occasion_type));
    expect(OCCASION_TYPES.filter((type) => type.key !== 'CUSTOM' && !covered.has(type.key))).toEqual([]);
  });

  it('know which festivals move', () => {
    expect(isMovable('DIWALI')).toBe(true);
    expect(isMovable('CHRISTMAS')).toBe(false);
    expect(isOccasionType('EID')).toBe(true);
    expect(isOccasionType('NOPE')).toBe(false);
  });
});
