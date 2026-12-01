import type { ComponentDef, FieldDef, FieldValue, FieldValues, Placement, Registry, Site, SiteDef, Trigger } from './types';

/**
 * Reading the component registry the API answers: which fields are asked for,
 * what they start with, and what a component may do where it is placed. What a
 * component takes is the server's alone; nothing here lists a component.
 */

/** Reads as "is filled in". */
const ANY = '*';

/** What an override may change: what visitors read, see and press. */
const OVERRIDABLE = new Set(['CONTENT', 'ACTION', 'MEDIA', 'APPEARANCE']);

/** JSON the server sent, or `fallback` when it is none. */
export function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

/** A value as text. A list, sections or nothing is no text. */
export const asText = (value: unknown): string => (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '');

const EMPTY: Readonly<Partial<Record<FieldDef['type'], () => FieldValue>>> = { BOOLEAN: () => false, COLORS: () => [], ENUM_LIST: () => [], SECTIONS: () => [] };

/** Empty, in the shape the field's input holds. */
export const emptyOf = (field: FieldDef): FieldValue => EMPTY[field.type]?.() ?? '';

export const defaultOf = (field: FieldDef): FieldValue => parseJson<FieldValue>(field.default_json, null) ?? emptyOf(field);

export const isFilled = (value: FieldValue | undefined): boolean => {
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && value !== undefined && value !== '' && value !== false;
};

/** Whether a field is asked for, given the component's other values. */
export function isFieldShown(field: FieldDef, values: FieldValues, fields: readonly FieldDef[]): boolean {
  if (!field.depends_on_field) return true;
  const parent = fields.find((one) => one.key === field.depends_on_field);
  // A value that only exists while its own parent is shown hides its children too.
  if (parent && !isFieldShown(parent, values, fields)) return false;
  const held = values[field.depends_on_field] ?? (parent ? defaultOf(parent) : null);
  if (field.depends_on_values.includes(ANY)) return isFilled(held);
  return field.depends_on_values.includes(asText(held));
}

export const shownFields = (def: ComponentDef, values: FieldValues): FieldDef[] => def.fields.filter((field) => isFieldShown(field, values, def.fields));

/** The fields one website or one variant may hold otherwise, as the component stands. */
export const overridableFields = (def: ComponentDef, values: FieldValues): FieldDef[] => shownFields(def, values).filter((field) => OVERRIDABLE.has(field.group));

export const defaultValues = (def: ComponentDef): FieldValues => Object.fromEntries(def.fields.map((field) => [field.key, defaultOf(field)]));

/** How a placed component takes space: the same form is a section of the page or a dialog over it. */
export function layerAt(def: ComponentDef, placement: Placement): ComponentDef['layer'] {
  if (placement === 'POPUP') return 'BLOCKING';
  if (def.layer === 'FLOATING' && (placement === 'INLINE_PRIMARY' || placement === 'INLINE_SECONDARY')) return 'FLOW';
  return def.layer;
}

/** The triggers that mean something where the component is: what is written into the page is simply there. */
export function triggersAt(def: ComponentDef, placement: Placement): readonly Trigger[] {
  const layer = layerAt(def, placement);
  return layer === 'FLOATING' || layer === 'BLOCKING' ? def.triggers : ['IMMEDIATE'];
}

/** Colours, a logo and a page of its own are simply there for as long as they run. */
export function hasFrequency(def: ComponentDef): boolean {
  return def.layer !== 'THEME' && def.layer !== 'PAGE';
}

/** A dialog can always be closed; the rest only when its type can be. */
export function canClose(def: ComponentDef, placement: Placement): boolean {
  return def.dismissible || layerAt(def, placement) === 'BLOCKING';
}

/** It has something a visitor can convert on. */
export const canConvert = (def: ComponentDef): boolean => def.layer !== 'PAGE' && def.fields.some((field) => field.group === 'ACTION' || field.group === 'FORM');

const supports = (site: SiteDef, placement: Placement, type: string): boolean => site.placements.some((one) => one.placement === placement && one.components.includes(type));

/** Where a component may go on every one of the chosen websites. */
export function placementsFor(def: ComponentDef, sites: readonly SiteDef[]): Placement[] {
  return def.placements.filter((placement) => sites.every((site) => supports(site, placement, def.type)));
}

/** The components that fit every chosen website somewhere. */
export const componentsFor = (registry: Registry, sites: readonly SiteDef[]): ComponentDef[] => [...registry.values()].filter((def) => placementsFor(def, sites).length > 0);

export const chosenSites = (all: readonly SiteDef[], chosen: readonly Site[]): SiteDef[] => all.filter(({ site }) => chosen.includes(site));

export interface PageOption {
  path: string;
  label: string;
}

const meets = (path: string, pattern: string): boolean => {
  if (pattern === '/*' || pattern === path) return true;
  return pattern.endsWith('/*') && path.startsWith(pattern.slice(0, -1));
};

/** The pages of the chosen websites a component can be kept to: every page, or only those that have its place. */
export function pageOptions(sites: readonly SiteDef[], placement?: Placement): PageOption[] {
  const found = new Map<string, PageOption>();
  for (const site of sites) {
    const slots = site.placements.find((one) => one.placement === placement)?.pages;
    for (const { path, label } of site.pages) {
      const reachable = !slots || slots.some((slot) => meets(path, slot) || meets(slot, path));
      if (reachable && !found.has(path)) found.set(path, { path, label });
    }
  }
  return [...found.values()];
}
