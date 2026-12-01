import { buildASTSchema, parse, type GraphQLEnumType, type GraphQLInputObjectType, type GraphQLObjectType } from 'graphql';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { occasionTypeDefs } from '../../../occasions/occasion.schema';
import { websiteCampaignTypeDefs } from '../../campaigns/wxCampaign.schema';
import { websiteOccasionTypeDefs } from '../../occasions/wxOccasion.schema';
import { WX_PERMISSIONS } from '../../shared/wx.access';
import { WX_EVENTS } from '../../shared/wx.figures';
import { WX_LEAD_TYPES, WX_FORM_FIELDS } from '../../shared/wx.fields';
import { componentDef, defaultValues, groupOf, isFieldShown, isIntrusive, layerOf, registryOf, shownFields } from '../../shared/wx.registry';
import { websiteExperienceTypeDefs } from '../../shared/wx.schema';
import { allSites, placementPages } from '../../shared/wx.sites';
import { CAMPAIGN_COMPONENTS, OCCASION_COMPONENTS, WX_DEVICES, WX_FIELD_TYPES, WX_PLACEMENTS, WX_STATUSES, WX_TRIGGERS, type WxComponentType } from '../../shared/wx.types';

/** The registry is the one place a component is described: everything else must say the same. */

const ALL = [...registryOf('CAMPAIGN'), ...registryOf('OCCASION')];

const ROOT = 'type Query { a: String } type Mutation { a: String } type Subscription { a: String } input TableQueryInput { a: String } enum WebsiteNavSite { MAIN PARTNERS ADS EARNWITH }';
const OTHERS = 'input ThemeTokensInput { a: String } type ThemeTokens { a: String }';

/** The module's own SDL, with the few names other modules own. */
function schemaOf() {
  const themed = [...occasionTypeDefs.definitions].filter((one) => 'name' in one && one.name?.value.startsWith('Occasion') && one.kind === 'EnumTypeDefinition');
  const sdl = [ROOT, OTHERS, websiteExperienceTypeDefs, websiteCampaignTypeDefs, websiteOccasionTypeDefs].join('\n');
  const ast = parse(sdl);
  return buildASTSchema({ ...ast, definitions: [...ast.definitions, ...themed] }, { assumeValidSDL: true });
}

const schema = schemaOf();
const enumValues = (name: string): string[] => (schema.getType(name) as GraphQLEnumType).getValues().map((one) => one.name).sort((a, b) => a.localeCompare(b));
const sorted = (list: readonly string[]): string[] => [...list].sort((a, b) => a.localeCompare(b));

describe('the components', () => {
  it('are the thirteen of a campaign and the twenty-three of an occasion', () => {
    expect(registryOf('CAMPAIGN').map((def) => def.type)).toEqual([...CAMPAIGN_COMPONENTS]);
    expect(registryOf('OCCASION').map((def) => def.type)).toEqual([...OCCASION_COMPONENTS]);
    expect(CAMPAIGN_COMPONENTS).toHaveLength(13);
    expect(OCCASION_COMPONENTS).toHaveLength(23);
  });

  it.each(ALL.map((def) => [def.type, def] as const))('%s is whole', (_type, def) => {
    expect(def.placements.length).toBeGreaterThan(0);
    expect(def.triggers.length).toBeGreaterThan(0);
    expect(def.devices.length).toBeGreaterThan(0);
    expect(def.help.length).toBeGreaterThan(10);
    const keys = def.fields.map((field) => field.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(ALL.map((def) => [def.type, def] as const))('%s depends only on fields it has, and starts with values it takes', (_type, def) => {
    for (const field of def.fields) {
      if (field.depends_on) expect(def.fields.map((one) => one.key)).toContain(field.depends_on.field);
      if (field.type === 'ENUM' && field.default !== undefined) expect(field.options).toContain(field.default);
      if (field.type === 'ENUM_LIST' || field.type === 'ENUM') expect((field.options ?? []).length).toBeGreaterThan(0);
    }
  });

  it('can go somewhere on every website', () => {
    for (const { site } of allSites()) for (const def of ALL) expect(def.placements.some((placement) => placementPages(site, placement).length > 0)).toBe(true);
  });

  it('a dialog or a takeover can always be closed, and counts as an interruption', () => {
    for (const def of ALL.filter((one) => one.layer === 'BLOCKING')) {
      expect(def.dismissible).toBe(true);
      expect(def.intrusive).toBe(true);
      expect(def.group).toBe('BLOCKING');
    }
  });

  it('exit intent is for a desktop only', () => {
    for (const def of ALL.filter((one) => one.triggers.includes('EXIT_INTENT'))) expect(def.devices).toEqual(['DESKTOP']);
  });

  it('an unknown type is a mistake in the code', () => {
    expect(() => componentDef('SPLASH' as WxComponentType)).toThrow('No website component is called SPLASH');
  });
});

describe('the API', () => {
  it('takes every value a component has, and answers with it', () => {
    const keys = sorted([...new Set(ALL.flatMap((def) => def.fields.map((field) => field.key)))]);
    const input = schema.getType('WebsiteComponentValuesInput') as GraphQLInputObjectType;
    const output = schema.getType('WebsiteComponentValues') as GraphQLObjectType;
    expect(sorted(Object.keys(input.getFields()))).toEqual(keys);
    expect(sorted(Object.keys(output.getFields()))).toEqual(keys);
  });

  it('takes exactly the options a field has', () => {
    const input = (schema.getType('WebsiteComponentValuesInput') as GraphQLInputObjectType).getFields();
    for (const def of ALL) {
      for (const field of def.fields.filter((one) => one.options)) {
        const named = String(input[field.key].type).replaceAll(/[[\]!]/g, '');
        for (const option of field.options ?? []) expect(enumValues(named)).toContain(option);
      }
    }
  });

  it('names the same components, places, devices, triggers and statuses', () => {
    expect(enumValues('WebsiteCampaignComponentType')).toEqual(sorted(CAMPAIGN_COMPONENTS));
    expect(enumValues('WebsiteOccasionComponentType')).toEqual(sorted(OCCASION_COMPONENTS));
    expect(enumValues('WebsiteExperiencePlacement')).toEqual(sorted(WX_PLACEMENTS));
    expect(enumValues('WebsiteExperienceDevice')).toEqual(sorted(WX_DEVICES));
    expect(enumValues('WebsiteExperienceTrigger')).toEqual(sorted(WX_TRIGGERS));
    expect(enumValues('WebsiteExperienceStatus')).toEqual(sorted(WX_STATUSES));
    expect(enumValues('WebsiteExperienceFieldType')).toEqual(sorted(WX_FIELD_TYPES));
    expect(enumValues('WebsiteExperienceEventType')).toEqual(sorted(WX_EVENTS));
    expect(enumValues('WebsiteExperiencePermission')).toEqual(sorted(WX_PERMISSIONS));
    expect(enumValues('WebsiteExperienceLeadType')).toEqual(sorted(WX_LEAD_TYPES));
    expect(enumValues('WebsiteExperienceFormField')).toEqual(sorted(WX_FORM_FIELDS));
  });
});

describe('what is asked for', () => {
  const bar = componentDef('STICKY_BOTTOM_BAR');
  const keysOf = (values: Record<string, string | boolean>) => shownFields(bar, values).map((field) => field.key);

  it('leaves out the countdown until it is on', () => {
    expect(keysOf({})).not.toContain('countdown_to');
    expect(keysOf({ show_countdown: true })).toContain('countdown_to');
  });

  it('follows a chain: the words at zero need the countdown and its end', () => {
    expect(keysOf({ show_countdown: true, countdown_end: 'SHOW_TEXT' })).toContain('countdown_end_text');
    expect(keysOf({ show_countdown: true, countdown_end: 'HIDE' })).not.toContain('countdown_end_text');
    expect(keysOf({ show_countdown: false, countdown_end: 'SHOW_TEXT' })).not.toContain('countdown_end_text');
  });

  it('asks where a button goes once it has words', () => {
    const banner = componentDef('INLINE_BANNER');
    const url = banner.fields.find((field) => field.key === 'secondary_cta_url');
    expect(url && isFieldShown(url, {}, banner.fields)).toBe(false);
    expect(url && isFieldShown(url, { secondary_cta_label: '' }, banner.fields)).toBe(false);
    expect(url && isFieldShown(url, { secondary_cta_label: 'More' }, banner.fields)).toBe(true);
  });

  it('reads a list as filled in when it has something', () => {
    const field = { key: 'b', type: 'TEXT' as const, group: 'CONTENT' as const, help: '', depends_on: { field: 'a', values: ['*'] } };
    expect(isFieldShown(field, { a: [] }, [field])).toBe(false);
    expect(isFieldShown(field, { a: ['x'] }, [field])).toBe(true);
    expect(isFieldShown(field, {}, [field])).toBe(false);
  });

  it('takes the parent’s own start when nothing is set', () => {
    const custom = componentDef('FLOATING_CTA').fields.find((field) => field.key === 'background_color');
    expect(custom && isFieldShown(custom, {}, componentDef('FLOATING_CTA').fields)).toBe(false);
    expect(custom && isFieldShown(custom, { theme: 'CUSTOM' }, componentDef('FLOATING_CTA').fields)).toBe(true);
  });

  it('starts a form with what it needs to be sent', () => {
    expect(defaultValues(componentDef('LEAD_FORM'))).toMatchObject({ lead_type: 'GENERAL', form_fields: ['EMAIL', 'PHONE', 'CITY'], form_submit_label: 'Send', theme: 'SITE' });
  });
});

describe('what competes', () => {
  it('is the place, where a place holds one thing', () => {
    expect(groupOf(componentDef('ANNOUNCEMENT_BAR'), 'TOP_BAR', {})).toBe('TOP_BAR');
    expect(groupOf(componentDef('FESTIVE_BAR'), 'TOP_BAR', {})).toBe('TOP_BAR');
    expect(groupOf(componentDef('HERO_BANNER'), 'HERO', {})).toBe('HERO');
    expect(groupOf(componentDef('VIDEO_BANNER'), 'HERO', {})).toBe('HERO');
    expect(groupOf(componentDef('STICKY_BOTTOM_BAR'), 'STICKY_BOTTOM', {})).toBe('STICKY_BOTTOM');
  });

  it('is every dialog together, a form in one included', () => {
    for (const type of ['PROMO_POPUP', 'TAKEOVER', 'EXIT_INTENT_POPUP', 'GREETING_POPUP', 'LEAD_FORM'] as const) expect(groupOf(componentDef(type), 'POPUP', {})).toBe('BLOCKING');
  });

  it('is the corner, for what floats', () => {
    expect(groupOf(componentDef('FLOATING_CTA'), 'FLOATING', {})).toBe('FLOATING_BOTTOM_RIGHT');
    expect(groupOf(componentDef('SLIDE_IN_CARD'), 'FLOATING', { position: 'BOTTOM_LEFT' })).toBe('FLOATING_BOTTOM_LEFT');
  });

  it('is nothing between two sections of a page', () => {
    expect(groupOf(componentDef('INLINE_BANNER'), 'INLINE_PRIMARY', {})).toBeNull();
    expect(groupOf(componentDef('OCCASION_CTA'), 'INLINE_PRIMARY', {})).toBeNull();
    expect(groupOf(componentDef('VIDEO_BANNER'), 'INLINE_PRIMARY', {})).toBeNull();
  });

  it('keeps a decoration over the hero beside the hero itself', () => {
    expect(groupOf(componentDef('HERO_ARTWORK'), 'HERO', {})).toBe('HERO_ARTWORK');
    expect(groupOf(componentDef('FESTIVE_ICONS'), 'HERO', {})).toBeNull();
  });

  it('a form is a section of the page, or a dialog that interrupts', () => {
    const form = componentDef('LEAD_FORM');
    expect([layerOf(form, 'INLINE_PRIMARY'), isIntrusive(form, 'INLINE_PRIMARY')]).toEqual(['FLOW', false]);
    expect([layerOf(form, 'POPUP'), isIntrusive(form, 'POPUP')]).toEqual(['BLOCKING', true]);
    expect(layerOf(componentDef('OCCASION_CTA'), 'INLINE_SECONDARY')).toBe('FLOW');
    expect(layerOf(componentDef('OCCASION_CTA'), 'FLOATING')).toBe('FLOATING');
  });
});

describe('the websites', () => {
  const WEBSITE = resolve(__dirname, '../../../../../../../../website');
  const FOLDERS = { MAIN: 'main-website', EARNWITH: 'earnwith-website', ADS: 'ads-website', PARTNERS: 'partners-website' } as const;
  /** Mounted on the page by the renderer itself, so no markup marks them. */
  const BY_RENDERER = new Set(['FLOATING', 'POPUP', 'OVERLAY', 'STICKY_BOTTOM', 'PAGE']);

  const filesOf = (folder: string): string[] =>
    readdirSync(folder).flatMap((name) => {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) return filesOf(path);
      return path.endsWith('.astro') ? [path] : [];
    });

  it.each(Object.entries(FOLDERS))('%s has a slot for every place it lists', (site, folder) => {
    const source = filesOf(join(WEBSITE, folder, 'src')).map((path) => readFileSync(path, 'utf8')).join('\n');
    const places = allSites().find((one) => one.site === site)?.placements.map((one) => one.placement) ?? [];
    expect(places.length).toBeGreaterThan(5);
    const missing = places.filter((place) => !BY_RENDERER.has(place) && !source.includes(`<ExperienceSlot name="${place}"`));
    expect(missing).toEqual([]);
    expect(source.includes('<SiteExperience')).toBe(true);
  });

  it.each(Object.entries(FOLDERS))('%s has both landing pages', (_site, folder) => {
    const pages = filesOf(join(WEBSITE, folder, 'src', 'pages')).map((path) => path.replaceAll('\\', '/'));
    expect(pages.some((path) => path.includes('/pages/campaign/'))).toBe(true);
    expect(pages.some((path) => path.includes('/pages/occasion/'))).toBe(true);
  });
});
