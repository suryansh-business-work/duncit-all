import { Bag } from './bag';
import type { Hidden, Plan } from './plan';
import type { Armed } from './triggers';
import type { Disposer, WxItem, WxPlacement } from './types';

/** One component that won its place: waiting for its moment, or on the page. */
export class Live {
  readonly bag = new Bag();
  /** Countdowns that can be run out by hand. */
  readonly endings = new Set<Disposer>();
  phase: 'WAITING' | 'COOLDOWN' | 'DRAWN' = 'WAITING';
  armed: Armed | null = null;
  root: HTMLElement | null = null;
  readonly item: WxItem;
  /** Changes when it would be drawn differently; the old drawing then goes. */
  readonly signature: string;

  constructor(item: WxItem, signature: string) {
    this.item = item;
    this.signature = signature;
  }

  get id(): string {
    return this.item.component_id;
  }

  isNamed(componentId: string | undefined): boolean {
    return componentId === undefined || this.id === componentId;
  }
}

/** What is drawn, what is not and why: what a preview tells the console. */
export interface EngineState {
  rendered: { component_id: string; type: string; placement: WxPlacement }[];
  hidden: Hidden[];
  errors: { component_id: string; message: string }[];
}

export function stateOf(lives: Iterable<Live>, plan: Plan, errors: ReadonlyMap<string, string>): EngineState {
  const state: EngineState = { rendered: [], hidden: [...plan.hidden], errors: [...errors].map(([component_id, message]) => ({ component_id, message })) };
  for (const { id, item, phase } of lives) {
    if (phase === 'DRAWN') state.rendered.push({ component_id: id, type: item.type, placement: item.placement });
    else state.hidden.push({ component_id: id, reason: phase === 'COOLDOWN' ? 'COOLDOWN' : 'WAITING_TRIGGER' });
  }
  return state;
}
