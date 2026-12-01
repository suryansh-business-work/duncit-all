import { componentDef, groupOf, layerOf } from './wx.registry';
import { overlap, type LiveWindow } from './wx.schedule';
import { patternsMeet, placementPages } from './wx.sites';
import type { WxComponent, WxKind, WxSite } from './wx.types';

/**
 * What would meet on the websites. Two components meet when they are in the
 * same group (one of a group shows at a time) on the same website, on a page
 * both reach, on a device both show on, while both are live. Who wins is never
 * left to chance: campaigns before occasions, then the higher priority, then
 * the one that started later, then the id.
 */

/** One record as the arbitration sees it: its live copy, or the copy about to go live. */
export interface Claim {
  kind: WxKind;
  entity_id: string;
  name: string;
  sites: readonly WxSite[];
  priority: number;
  windows: readonly LiveWindow[];
  components: readonly WxComponent[];
  /** An occasion can be kept to some pages as a whole. */
  pages: readonly string[];
}

export interface WxConflict {
  severity: 'WARNING' | 'BLOCKING';
  site: WxSite;
  placement: WxComponent['placement'];
  component_id: string;
  other_kind: WxKind;
  other_id: string;
  other_name: string;
  other_component_id: string;
  other_component_type: string;
  winner: 'THIS' | 'OTHER';
  reason: string;
  suggestion: string;
}

const firstStart = (claim: Claim): number => Math.min(...claim.windows.map((window) => window.starts_at.getTime()), Number.POSITIVE_INFINITY);

/** Negative when `a` comes first. The one order used by the websites and by this check. */
export function precedence(a: Pick<Claim, 'kind' | 'priority' | 'entity_id'> & { start: number }, b: Pick<Claim, 'kind' | 'priority' | 'entity_id'> & { start: number }): number {
  if (a.kind !== b.kind) return a.kind === 'CAMPAIGN' ? -1 : 1;
  if (a.priority !== b.priority) return b.priority - a.priority;
  if (a.start !== b.start) return b.start - a.start;
  return a.entity_id < b.entity_id ? -1 : 1;
}

const groupFor = (component: WxComponent): string | null => groupOf(componentDef(component.type), component.placement, component.values);

/** The pages a component reaches on a website: its own, kept to the record's and to where the slot exists. */
function reach(component: WxComponent, claim: Claim, site: WxSite): string[] {
  const slots = placementPages(site, component.placement);
  const narrowed = (list: readonly string[], to: readonly string[]): string[] => (to.length === 0 ? [...list] : to.filter((pattern) => list.some((one) => patternsMeet(one, pattern))));
  return narrowed(narrowed(slots, claim.pages), component.pages);
}

function meetOnAPage(a: string[], b: string[], excluded: readonly string[]): boolean {
  return a.some((one) => b.some((two) => patternsMeet(one, two) && !(one === two && excluded.includes(one))));
}

const shareDevice = (a: WxComponent, b: WxComponent): boolean => a.devices.some((device) => b.devices.includes(device));
const shareTime = (a: Claim, b: Claim): boolean => a.windows.some((one) => b.windows.some((two) => overlap(one, two)));

/** Two things a visitor must close, both at the very top: nothing but a person can say which matters more. */
function isBlockingTie(a: Claim, one: WxComponent, b: Claim, two: WxComponent): boolean {
  const both = layerOf(componentDef(one.type), one.placement) === 'BLOCKING' && layerOf(componentDef(two.type), two.placement) === 'BLOCKING';
  const takeover = one.type === 'TAKEOVER' && two.type === 'TAKEOVER';
  return both && takeover && a.kind === b.kind && a.priority === b.priority;
}

const PLACE_WORDS: Readonly<Record<string, string>> = {
  TOP_BAR: 'the bar above the header',
  HERO: 'the opening banner',
  STICKY_BOTTOM: 'the bottom bar',
  BLOCKING: 'the dialog over the page',
};

function describe(claim: Claim, other: Claim, group: string, winner: 'THIS' | 'OTHER'): { reason: string; suggestion: string } {
  const place = PLACE_WORDS[group] ?? `the same place (${group.toLowerCase().replaceAll('_', ' ')})`;
  const first = winner === 'THIS' ? claim : other;
  const stronger = claim.priority === other.priority ? 'it has the later start' : 'it has the higher priority';
  const why = claim.kind === other.kind ? stronger : 'campaigns come before occasions';
  return {
    reason: `Both want ${place} at the same time. "${first.name}" shows, because ${why}; the other one shows to visitors who cannot see it or closed it.`,
    suggestion: `Change the dates, the pages or the devices of one of them${claim.kind === other.kind ? ', or their priorities' : ''}, or move one to another place.`,
  };
}

function conflictOf(claim: Claim, component: WxComponent, other: Claim, theirs: WxComponent, site: WxSite, group: string): WxConflict {
  const wins = precedence({ ...claim, start: firstStart(claim) }, { ...other, start: firstStart(other) }) < 0 ? 'THIS' : 'OTHER';
  const tie = isBlockingTie(claim, component, other, theirs);
  const words = describe(claim, other, group, wins);
  return {
    severity: tie ? 'BLOCKING' : 'WARNING',
    site,
    placement: component.placement,
    component_id: component.id,
    other_kind: other.kind,
    other_id: other.entity_id,
    other_name: other.name,
    other_component_id: theirs.id,
    other_component_type: theirs.type,
    winner: wins,
    ...words,
    ...(tie ? { reason: `"${other.name}" also takes over the whole screen then, with the same priority.`, suggestion: 'Give one of them a higher priority, or other dates.' } : {}),
  };
}

function componentsMeet(claim: Claim, component: WxComponent, other: Claim, theirs: WxComponent, site: WxSite): boolean {
  if (!component.enabled || !theirs.enabled || !shareDevice(component, theirs)) return false;
  const excluded = [...component.exclude_pages, ...theirs.exclude_pages];
  return meetOnAPage(reach(component, claim, site), reach(theirs, other, site), excluded);
}

/** Everything `claim` would meet among `others`. */
export function conflictsOf(claim: Claim, others: readonly Claim[]): WxConflict[] {
  const found: WxConflict[] = [];
  for (const other of others) {
    if (other.kind === claim.kind && other.entity_id === claim.entity_id) continue;
    if (!shareTime(claim, other)) continue;
    for (const site of claim.sites.filter((one) => other.sites.includes(one))) {
      for (const component of claim.components) {
        const group = groupFor(component);
        if (!group) continue;
        const rivals = other.components.filter((theirs) => groupFor(theirs) === group && componentsMeet(claim, component, other, theirs, site));
        found.push(...rivals.map((theirs) => conflictOf(claim, component, other, theirs, site, group)));
      }
    }
  }
  return found;
}

/** Every meeting among a set of records, each pair once. */
export function allConflicts(claims: readonly Claim[]): WxConflict[] {
  return claims.flatMap((claim, index) => conflictsOf(claim, claims.slice(index + 1)));
}
