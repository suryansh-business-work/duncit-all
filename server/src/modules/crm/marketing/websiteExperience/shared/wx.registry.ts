import { CAMPAIGN_REGISTRY } from './wx.registry.campaign';
import { OCCASION_REGISTRY } from './wx.registry.occasion';
import type { WxComponentDef, WxComponentType, WxFieldDef, WxKind, WxPlacement, WxValue, WxValues } from './wx.types';
import { ANY } from './wx.fields';

/**
 * Every component of both systems, looked up by type. What a component takes
 * and how it behaves is decided here and nowhere else: the console builds its
 * form from this list, the validator holds values to it, the websites are sent
 * its layer and group, and the MCP tools describe it.
 */
const ALL: readonly WxComponentDef[] = [...CAMPAIGN_REGISTRY, ...OCCASION_REGISTRY];
const BY_TYPE: ReadonlyMap<string, WxComponentDef> = new Map(ALL.map((def) => [def.type, def]));

export const registryOf = (kind: WxKind): readonly WxComponentDef[] => (kind === 'CAMPAIGN' ? CAMPAIGN_REGISTRY : OCCASION_REGISTRY);

export function componentDef(type: WxComponentType): WxComponentDef {
  const def = BY_TYPE.get(type);
  if (!def) throw new Error(`No website component is called ${type}`);
  return def;
}

const isFilled = (value: WxValue | undefined): boolean => {
  if (Array.isArray(value)) return value.length > 0;
  return value !== null && value !== undefined && value !== '' && value !== false;
};

/** A value as text. A list, sections or nothing is no text. */
export const textOf = (value: WxValue | undefined): string => (value === undefined || typeof value === 'object' ? '' : String(value));

/** Whether a field is asked for, given the component's other values. */
export function isFieldShown(field: WxFieldDef, values: WxValues, fields: readonly WxFieldDef[]): boolean {
  if (!field.depends_on) return true;
  const parent = fields.find((one) => one.key === field.depends_on?.field);
  // A value that only exists while its own parent is shown hides its children too.
  if (parent && !isFieldShown(parent, values, fields)) return false;
  const held = values[field.depends_on.field] ?? parent?.default ?? null;
  if (field.depends_on.values.includes(ANY)) return isFilled(held);
  return field.depends_on.values.includes(textOf(held));
}

export const shownFields = (def: WxComponentDef, values: WxValues): WxFieldDef[] => def.fields.filter((field) => isFieldShown(field, values, def.fields));

/** The values a component starts with. */
export function defaultValues(def: WxComponentDef): WxValues {
  return Object.fromEntries(def.fields.flatMap((field) => (field.default === undefined ? [] : [[field.key, field.default] as const])));
}

/**
 * The group a placed component competes in: one of a group shows at a time.
 * A placement that only holds one thing (the top bar, the opening banner, the
 * bottom bar) is a group by itself, and floating things compete per corner.
 */
export function groupOf(def: WxComponentDef, placement: WxPlacement, values: WxValues): string | null {
  if (placement === 'POPUP') return 'BLOCKING';
  if (def.layer === 'FLOW' && (placement === 'TOP_BAR' || placement === 'HERO')) return placement;
  if (placement === 'FLOATING') return `FLOATING_${textOf(values.position) || 'BOTTOM_RIGHT'}`;
  return def.group === 'FLOATING' ? null : def.group;
}

/** How a placed component takes space: the same form is a section of the page or a dialog over it. */
export function layerOf(def: WxComponentDef, placement: WxPlacement): WxComponentDef['layer'] {
  if (placement === 'POPUP') return 'BLOCKING';
  if (def.layer === 'FLOATING' && (placement === 'INLINE_PRIMARY' || placement === 'INLINE_SECONDARY')) return 'FLOW';
  return def.layer;
}

export const isIntrusive = (def: WxComponentDef, placement: WxPlacement): boolean => def.intrusive || placement === 'POPUP';
