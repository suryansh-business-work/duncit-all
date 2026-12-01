import { parseJson } from '../../website-experience/registry';
import type { Placement, SiteDef } from '../../website-experience/types';

/** One component of what a page is sent at this moment. The first of a place is the one visitors see. */
export interface ActiveItem {
  kind: string;
  entity_id: string;
  component_id: string;
  type: string;
  placement: string;
  group: string | null;
}

/** A place of a website, with everything that wants it now, the winners first. */
export interface PlaceRow {
  placement: Placement;
  /** The pages it exists on. */
  pages: string[];
  components: string[];
  active: ActiveItem[];
  lastSeenAt: string | null;
}

/** The items of the configuration the server answered as text. */
export function activeItems(json: string | undefined): ActiveItem[] {
  const config = parseJson<{ items?: ActiveItem[] } | null>(json, null);
  return Array.isArray(config?.items) ? config.items : [];
}

export function placeRows(site: SiteDef | undefined, items: readonly ActiveItem[], slots: readonly { placement: Placement; last_seen_at?: string | null }[]): PlaceRow[] {
  return (site?.placements ?? []).map(({ placement, pages, components }) => ({
    placement,
    pages,
    components,
    active: items.filter((item) => item.placement === placement),
    lastSeenAt: slots.find((slot) => slot.placement === placement)?.last_seen_at ?? null,
  }));
}
