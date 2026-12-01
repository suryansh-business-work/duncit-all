import type { WebsiteCampaignComponentInput, WebsiteComponentSection, WebsiteOccasionComponentInput } from '@duncit/gql-types';
import { canConvert, defaultOf, defaultValues, emptyOf, hasFrequency, isFieldShown, layerAt, placementsFor, shownFields, triggersAt } from './registry';
import type { ApiComponent, ApiValues, ApiValuesInput, ComponentDef, ComponentValues, FieldDef, FieldValue, FieldValues, OverrideValues, Placement, Registry, SiteDef } from './types';

/** Between the API's components and the ones the editor holds. */

const HOURS = '24';
const DELAY = '5';
const SCROLL = '40';

/** The values the API sent, without the ones it left empty and what Apollo adds. */
function sentValues(values: ApiValues): FieldValues {
  const entries = Object.entries(values).filter(([key]) => key !== '__typename');
  return Object.fromEntries(entries.flatMap(([key, value]) => (isHeld(value) ? [[key, plain(value)]] : [])));
}

type ApiValue = ApiValues[keyof ApiValues];

const isHeld = (value: ApiValue): value is NonNullable<ApiValue> => value !== null && value !== undefined;

const areSections = (value: readonly unknown[]): value is WebsiteComponentSection[] => value.some((one) => typeof one === 'object');

/** A list of its own: sections without the type names Apollo adds. */
const plainList = (value: string[] | WebsiteComponentSection[]): FieldValue => (areSections(value) ? value.map(({ heading, body, image_url }) => ({ heading, body, image_url })) : [...value]);

const plain = (value: NonNullable<ApiValue>): FieldValue => (Array.isArray(value) ? plainList(value) : value);

/**
 * A component's values as the form holds them. A field that is shown and empty
 * was emptied; one that is hidden starts from its default when it is shown.
 */
export function valuesFromApi(def: ComponentDef, values: ApiValues): FieldValues {
  const sent = sentValues(values);
  const valueOf = (field: FieldDef): FieldValue => sent[field.key] ?? (isFieldShown(field, sent, def.fields) ? emptyOf(field) : defaultOf(field));
  return Object.fromEntries(def.fields.map((field) => [field.key, valueOf(field)]));
}

/** Only an empty text can say that a default was taken away; anything else that is empty is left out. */
function isSent(field: FieldDef, value: FieldValue | undefined): boolean {
  if (value === undefined || value === null) return false;
  if (value !== '') return true;
  return Boolean(field.default_json) && (field.type === 'TEXT' || field.type === 'LONG_TEXT');
}

const pick = (fields: readonly FieldDef[], values: FieldValues): ApiValuesInput => Object.fromEntries(fields.filter((field) => isSent(field, values[field.key])).map((field) => [field.key, values[field.key]]));

/** The values as the API takes them: what is not asked for right now is not sent. */
export const valuesToApi = (def: ComponentDef, values: FieldValues): ApiValuesInput => pick(shownFields(def, values), values);

/** The values that differ, as they were typed. An emptied one is no difference. */
const overrideToApi = (def: ComponentDef, values: FieldValues): ApiValuesInput => pick(def.fields.filter((field) => field.key in values), values);

const overridesFromApi = (overrides: ApiComponent['site_overrides']): OverrideValues[] => overrides.map(({ site, values }) => ({ site, values: sentValues(values) }));

export const variantValuesFromApi = sentValues;
export const variantValuesToApi = overrideToApi;

/** A saved component, or one of a template, in the editor. */
export function componentFromApi(component: ApiComponent, def: ComponentDef, id = component.id): ComponentValues {
  return {
    id,
    type: component.type,
    enabled: component.enabled,
    placement: component.placement,
    values: valuesFromApi(def, component.values),
    site_overrides: overridesFromApi(component.site_overrides),
    pages: [...component.pages],
    exclude_pages: [...component.exclude_pages],
    devices: [...component.devices],
    trigger: component.trigger,
    delay_seconds: String(component.delay_seconds || DELAY),
    scroll_percent: String(component.scroll_percent || SCROLL),
    frequency: component.frequency,
    frequency_hours: String(component.frequency_hours || HOURS),
    max_views: String(component.max_views),
    dismissible: component.dismissible,
    dismiss_hours: String(component.dismiss_hours),
    suppress_after_conversion: 'suppress_after_conversion' in component && component.suppress_after_conversion,
  };
}

/** Every component whose type this console knows; a type it was not told about is kept out rather than broken. */
export function componentsFromApi(components: readonly ApiComponent[], registry: Registry, idOf: (component: ApiComponent) => string = ({ id }) => id): ComponentValues[] {
  return components.flatMap((component) => {
    const def = registry.get(component.type);
    return def ? [componentFromApi(component, def, idOf(component))] : [];
  });
}

/** What a component shows on, starts with and waits for where it has just been put. */
export function placedDefaults(def: ComponentDef, placement: Placement): Pick<ComponentValues, 'placement' | 'trigger' | 'frequency'> {
  return { placement, trigger: triggersAt(def, placement)[0], frequency: layerAt(def, placement) === 'BLOCKING' ? 'ONCE_PER_SESSION' : 'EVERY_VISIT' };
}

/** A new component in the first place that every chosen website has for it. */
export function newComponent(def: ComponentDef, sites: readonly SiteDef[]): ComponentValues {
  const [placement = def.placements[0]] = placementsFor(def, sites);
  return {
    id: crypto.randomUUID(),
    type: def.type as ComponentValues['type'],
    enabled: true,
    ...placedDefaults(def, placement),
    values: defaultValues(def),
    site_overrides: [],
    pages: [],
    exclude_pages: [],
    devices: [...def.devices],
    delay_seconds: DELAY,
    scroll_percent: SCROLL,
    frequency_hours: HOURS,
    max_views: '0',
    dismissible: def.dismissible,
    dismiss_hours: HOURS,
    suppress_after_conversion: false,
  };
}

type Input = WebsiteCampaignComponentInput | WebsiteOccasionComponentInput;

/** When and how often it shows; a rule its type does not have is not sent. */
function rulesToApi(component: ComponentValues, def: ComponentDef) {
  return {
    devices: component.devices,
    trigger: component.trigger,
    ...(component.trigger === 'DELAY' && { delay_seconds: Number(component.delay_seconds) }),
    ...(component.trigger === 'SCROLL' && { scroll_percent: Number(component.scroll_percent) }),
    ...(hasFrequency(def) && {
      frequency: component.frequency,
      max_views: Number(component.max_views),
      ...(component.frequency === 'ONCE_PER_PERIOD' && { frequency_hours: Number(component.frequency_hours) }),
    }),
    ...(def.dismissible && { dismissible: component.dismissible || layerAt(def, component.placement) === 'BLOCKING' }),
    dismiss_hours: Number(component.dismiss_hours),
  };
}

function componentToApi(component: ComponentValues, def: ComponentDef, sites: readonly string[]): Input {
  return {
    id: component.id,
    type: component.type,
    enabled: component.enabled,
    placement: component.placement,
    values: valuesToApi(def, component.values),
    site_overrides: component.site_overrides.filter(({ site }) => sites.includes(site)).map(({ site, values }) => ({ site, values: overrideToApi(def, values) })),
    pages: component.pages,
    exclude_pages: component.exclude_pages,
    ...rulesToApi(component, def),
  } as Input;
}

export function campaignComponentsToApi(components: readonly ComponentValues[], registry: Registry, sites: readonly string[]): WebsiteCampaignComponentInput[] {
  return components.flatMap((component) => {
    const def = registry.get(component.type);
    if (!def) return [];
    const input = componentToApi(component, def, sites) as WebsiteCampaignComponentInput;
    return [{ ...input, ...(canConvert(def) && { suppress_after_conversion: component.suppress_after_conversion }) }];
  });
}

export function occasionComponentsToApi(components: readonly ComponentValues[], registry: Registry, sites: readonly string[]): WebsiteOccasionComponentInput[] {
  return components.flatMap((component) => {
    const def = registry.get(component.type);
    return def ? [componentToApi(component, def, sites) as WebsiteOccasionComponentInput] : [];
  });
}

/** ISO, or null for a moment that was left empty. */
export const momentToApi = (value: string): string | null => value || null;
