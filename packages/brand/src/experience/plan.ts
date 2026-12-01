import { moment } from './clock';
import type { WxDevice, WxHiddenReason, WxItem, WxPlacement } from './types';

/** Everything that decides which components this visitor sees right now. */
export interface PlanInput {
  items: readonly WxItem[];
  device: WxDevice;
  finePointer: boolean;
  /** The places this page has. */
  slots: ReadonlySet<WxPlacement>;
  now: number;
  /** Components already drawn or waiting: how often they were seen no longer counts against them. */
  kept: ReadonlySet<string>;
  /** Places where something was closed in this page view. */
  closedPlaces: ReadonlySet<string>;
  /** Components whose countdown ran out. */
  ended: ReadonlySet<string>;
  /** Components that could not be drawn. */
  failed: ReadonlySet<string>;
  isSpent: (item: WxItem) => boolean;
}

export interface Hidden {
  component_id: string;
  reason: WxHiddenReason;
}

export interface Plan {
  winners: WxItem[];
  hidden: Hidden[];
}

/** The place a component competes for. Without a group it competes with nobody. */
export const placeOf = (item: WxItem): string => (item.placement === 'PAGE' ? 'PAGE' : (item.group ?? item.component_id));

const wrongDevice = (item: WxItem, input: PlanInput): boolean => {
  if (!item.devices.includes(input.device)) return true;
  return item.trigger === 'EXIT_INTENT' && !(input.device === 'DESKTOP' && input.finePointer);
};

/** Why this visitor cannot see an item, whatever else there is; null when they can. */
function obstacle(item: WxItem, input: PlanInput): WxHiddenReason | null {
  const end = moment(item.ends_at);
  if (input.failed.has(item.component_id)) return 'ERROR';
  if (input.ended.has(item.component_id) || (end !== null && end <= input.now)) return 'ENDED';
  if (wrongDevice(item, input)) return 'DEVICE';
  if (!input.slots.has(item.placement)) return 'NO_SLOT';
  if (input.kept.has(item.component_id)) return null;
  return input.isSpent(item) || input.closedPlaces.has(placeOf(item)) ? 'DISMISSED' : null;
}

/**
 * The first of each place, in the order the server sent, that this visitor can
 * see. A whole-theme override also takes the place of a plain accent.
 */
export function planFor(input: PlanInput): Plan {
  const taken = new Set<string>();
  const plan: Plan = { winners: [], hidden: [] };
  for (const item of input.items) {
    const reason = obstacle(item, input) ?? (taken.has(placeOf(item)) ? 'GROUP' : null);
    if (reason) {
      plan.hidden.push({ component_id: item.component_id, reason });
    } else {
      taken.add(placeOf(item));
      plan.winners.push(item);
    }
  }
  return taken.has('THEME') ? withoutAccent(plan) : plan;
}

function withoutAccent(plan: Plan): Plan {
  const accents = plan.winners.filter((item) => item.group === 'ACCENT');
  return {
    winners: plan.winners.filter((item) => item.group !== 'ACCENT'),
    hidden: [...plan.hidden, ...accents.map((item): Hidden => ({ component_id: item.component_id, reason: 'GROUP' }))],
  };
}
