import { randomUUID } from 'node:crypto';
import { inSequence } from '@utils/in-sequence';
import type { WxIssues } from './wx.errors';
import { componentDef, defaultValues, layerOf } from './wx.registry';
import { normalizePattern, placementPages, patternsMeet, siteDef } from './wx.sites';
import { readOverride, readValues } from './wx.values';
import type { WxComponent, WxComponentDef, WxComponentType, WxDevice, WxFrequency, WxPlacement, WxSite, WxSiteOverride, WxTrigger } from './wx.types';

/** A component as the API sends it; GraphQL has already checked the enums. */
export interface ComponentInput {
  id?: string | null;
  type: WxComponentType;
  enabled?: boolean | null;
  placement?: WxPlacement | null;
  values: Record<string, unknown>;
  site_overrides?: { site: WxSite; values: Record<string, unknown> }[] | null;
  pages?: string[] | null;
  exclude_pages?: string[] | null;
  devices?: WxDevice[] | null;
  trigger?: WxTrigger | null;
  delay_seconds?: number | null;
  scroll_percent?: number | null;
  frequency?: WxFrequency | null;
  frequency_hours?: number | null;
  max_views?: number | null;
  dismissible?: boolean | null;
  dismiss_hours?: number | null;
  suppress_after_conversion?: boolean | null;
}

export const COMPONENT_LIMITS = {
  components: 12,
  pages: 20,
  path: 200,
  delay: { min: 1, max: 600 },
  scroll: { min: 1, max: 100 },
  hours: { min: 1, max: 2160 },
  views: { min: 0, max: 100 },
} as const;

const DEFAULT_DELAY = 5;
const DEFAULT_SCROLL = 40;
const DEFAULT_HOURS = 24;

const ID = /^[\w-]{6,64}$/;

function whole(value: number | null | undefined, range: { min: number; max: number }, fallback: number, at: string, issues: WxIssues): number {
  if (value === null || value === undefined) return fallback;
  if (!Number.isInteger(value) || value < range.min || value > range.max) issues.add(at, `A whole number from ${range.min} to ${range.max}.`);
  return value;
}

/** Route patterns, each one a page some chosen website really has. */
export function readPatterns(raw: readonly string[] | null | undefined, sites: readonly WxSite[], at: string, issues: WxIssues): string[] {
  const patterns = [...new Set((raw ?? []).map(normalizePattern))];
  if (patterns.length > COMPONENT_LIMITS.pages) issues.add(at, `At most ${COMPONENT_LIMITS.pages} pages.`);
  const pages = sites.flatMap((site) => siteDef(site).pages.map((page) => page.path));
  patterns.forEach((pattern, index) => {
    const known = pages.some((page) => patternsMeet(page, pattern));
    if (pattern.length > COMPONENT_LIMITS.path) issues.add(`${at}[${index}]`, 'This path is too long.');
    else if (sites.length > 0 && !known) issues.add(`${at}[${index}]`, `None of the chosen websites has a page at ${pattern}.`);
  });
  return patterns;
}

/** The triggers that mean something where the component is: what is written into the page is simply there. */
export function triggersAt(def: WxComponentDef, placement: WxPlacement): readonly WxTrigger[] {
  const layer = layerOf(def, placement);
  return layer === 'FLOATING' || layer === 'BLOCKING' ? def.triggers : ['IMMEDIATE'];
}

function checkPlacement(def: WxComponentDef, placement: WxPlacement, pages: readonly string[], sites: readonly WxSite[], at: string, issues: WxIssues): void {
  if (!def.placements.includes(placement)) {
    issues.add(`${at}.placement`, `${def.type} goes in ${def.placements.join(', ')}.`);
    return;
  }
  const reachable = sites.some((site) => placementPages(site, placement).some((slot) => pages.length === 0 || pages.some((page) => patternsMeet(slot, page))));
  if (sites.length > 0 && !reachable) issues.add(`${at}.pages`, `${placement} does not exist on any of these pages.`);
}

async function readSiteOverrides(input: ComponentInput, def: WxComponentDef, base: WxComponent['values'], sites: readonly WxSite[], at: string, issues: WxIssues): Promise<WxSiteOverride[]> {
  const given = input.site_overrides ?? [];
  const overrides = await inSequence(given, async ({ site, values: raw }, index) => {
    const where = `${at}.site_overrides[${index}]`;
    if (!sites.includes(site)) issues.add(`${where}.site`, `${siteDef(site).name} is not one of the chosen websites.`);
    if (given.findIndex((one) => one.site === site) < index) issues.add(`${where}.site`, 'One override for each website.');
    return { site, values: await readOverride(def, raw, base, `${where}.values`, issues) };
  });
  return overrides.filter(({ values }) => Object.keys(values).length > 0);
}

function readDevices(input: ComponentInput, def: WxComponentDef, at: string, issues: WxIssues): WxDevice[] {
  const devices = [...new Set(input.devices ?? def.devices)];
  if (devices.length === 0) issues.add(`${at}.devices`, 'Pick at least one device.');
  const wrong = devices.find((device) => !def.devices.includes(device));
  if (wrong) issues.add(`${at}.devices`, `${def.type} does not show on ${wrong}.`);
  return devices;
}

function readTrigger(input: ComponentInput, def: WxComponentDef, placement: WxPlacement, at: string, issues: WxIssues): WxTrigger {
  const allowed = triggersAt(def, placement);
  const trigger = input.trigger ?? allowed[0];
  if (!allowed.includes(trigger)) issues.add(`${at}.trigger`, `${def.type} in ${placement} shows on ${allowed.join(', ')}.`);
  return trigger;
}

/**
 * What can be closed. A component that interrupts the visitor always can, so a
 * campaign can never hold a website behind a dialog.
 */
function readDismissible(input: ComponentInput, def: WxComponentDef, placement: WxPlacement, at: string, issues: WxIssues): boolean {
  const blocking = layerOf(def, placement) === 'BLOCKING';
  if (input.dismissible === false && blocking) issues.add(`${at}.dismissible`, 'A dialog can always be closed.');
  if (input.dismissible === true && !def.dismissible) issues.add(`${at}.dismissible`, `${def.type} cannot be closed.`);
  return blocking || (input.dismissible ?? def.dismissible);
}

/** One component, checked against its registry entry and the chosen websites. */
export async function readComponent(input: ComponentInput, sites: readonly WxSite[], at: string, issues: WxIssues): Promise<WxComponent> {
  const def = componentDef(input.type);
  const placement = input.placement ?? def.placements[0];
  const values = await readValues(def, { ...defaultValues(def), ...input.values }, `${at}.values`, issues);
  const pages = readPatterns(input.pages, sites, `${at}.pages`, issues);
  const trigger = readTrigger(input, def, placement, at, issues);
  const frequency = input.frequency ?? (layerOf(def, placement) === 'BLOCKING' ? 'ONCE_PER_SESSION' : 'EVERY_VISIT');
  checkPlacement(def, placement, pages, sites, at, issues);
  if (input.id && !ID.test(input.id)) issues.add(`${at}.id`, 'Not a component id.');
  return {
    id: input.id ?? randomUUID(),
    type: input.type,
    enabled: input.enabled ?? true,
    placement,
    values,
    site_overrides: await readSiteOverrides(input, def, values, sites, at, issues),
    pages,
    exclude_pages: readPatterns(input.exclude_pages, sites, `${at}.exclude_pages`, issues),
    devices: readDevices(input, def, at, issues),
    trigger,
    delay_seconds: trigger === 'DELAY' ? whole(input.delay_seconds, COMPONENT_LIMITS.delay, DEFAULT_DELAY, `${at}.delay_seconds`, issues) : 0,
    scroll_percent: trigger === 'SCROLL' ? whole(input.scroll_percent, COMPONENT_LIMITS.scroll, DEFAULT_SCROLL, `${at}.scroll_percent`, issues) : 0,
    frequency,
    frequency_hours: frequency === 'ONCE_PER_PERIOD' ? whole(input.frequency_hours, COMPONENT_LIMITS.hours, DEFAULT_HOURS, `${at}.frequency_hours`, issues) : 0,
    max_views: whole(input.max_views, COMPONENT_LIMITS.views, 0, `${at}.max_views`, issues),
    dismissible: readDismissible(input, def, placement, at, issues),
    dismiss_hours: whole(input.dismiss_hours, COMPONENT_LIMITS.hours, DEFAULT_HOURS, `${at}.dismiss_hours`, issues),
    suppress_after_conversion: input.suppress_after_conversion ?? false,
  };
}

/** Every component of a record; ids and landing addresses are unique among them. */
export async function readComponents(inputs: readonly ComponentInput[], sites: readonly WxSite[], issues: WxIssues): Promise<WxComponent[]> {
  if (inputs.length > COMPONENT_LIMITS.components) issues.add('components', `At most ${COMPONENT_LIMITS.components} components.`);
  const components = await inSequence(inputs, (input, index) => readComponent(input, sites, `components[${index}]`, issues));
  const ids = components.map((component) => component.id);
  ids.forEach((id, index) => {
    if (ids.indexOf(id) !== index) issues.add(`components[${index}].id`, 'Two components have the same id.');
  });
  if (components.filter((component) => component.placement === 'PAGE').length > 1) issues.add('components', 'One page of its own for each record.');
  return components;
}
