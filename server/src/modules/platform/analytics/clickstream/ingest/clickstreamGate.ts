import type { ProductEventDTO } from '../../analytics.validator';
import type { EffectiveConfig } from '../config/clickstreamConfig.resolve';
import { screenMatches } from '../config/clickstreamConfig.resolve';
import { registeredEvent } from '../clickstream.registry';
import type { DropReason } from '../runtime/clickstreamRuntime.model';
import { inSample } from './sampling';

/**
 * The server's copy of the decisions the apps make before sending (spec §10:
 * "a disabled collection feature must stop collecting data at the source").
 * The apps already drop what their config turns off; this drops it again for
 * an old build, a stale config or a hand-made request, and counts why.
 *
 * Pure: the caller supplies the effective config, the events each session
 * already holds, and whether today's quota is spent.
 */

export interface GateInput {
  events: readonly ProductEventDTO[];
  effective: EffectiveConfig;
  /** Events each session of the batch already stored. */
  sessionCounts: ReadonlyMap<string, number>;
  /** Today's ingestion quota is spent: only essential events are kept. */
  overQuota: boolean;
  /** The batch's size in bytes, as sent. */
  bytes: number;
}

export interface GateResult {
  kept: ProductEventDTO[];
  dropped: Partial<Record<DropReason, number>>;
}

const isEssential = (name: string) => registeredEvent(name).priority === 'ESSENTIAL';

function excludedByScreen(event: ProductEventDTO, effective: EffectiveConfig): boolean {
  const screen = event.screen_name ?? '';
  if (!screen) return false;
  if (effective.excluded_screens.some((pattern) => screenMatches(pattern, screen))) return true;
  return effective.screen_rules.some(
    (rule) => screenMatches(rule.screen, screen) && (rule.all_off || rule.events_off.includes(event.event_name))
  );
}

function excludedByComponent(event: ProductEventDTO, effective: EffectiveConfig): boolean {
  const component = event.element_id ?? '';
  if (!component) return false;
  if (effective.excluded_components.includes(component)) return true;
  return effective.component_rules.some(
    (rule) => rule.component === component && (rule.all_off || rule.events_off.includes(event.event_name))
  );
}

const PAUSED: Readonly<Record<string, readonly string[]>> = { NONE: [], WARNING: ['VERBOSE'], CRITICAL: ['VERBOSE', 'NORMAL'] };

/** THROTTLED only when the event's own switch is on and the throttle is what paused it; otherwise DISABLED. */
function disabledOrThrottled(name: string, effective: EffectiveConfig): DropReason {
  if (!effective.enabled) return 'DISABLED';
  const entry = registeredEvent(name);
  const pausedByThrottle = PAUSED[effective.throttle].includes(entry.priority) && effective.features[entry.feature] === true;
  return pausedByThrottle ? 'THROTTLED' : 'DISABLED';
}

/** The first reason an event may not be stored, or null when it may. */
function reasonToDrop(event: ProductEventDTO, input: GateInput, used: Map<string, number>): DropReason | null {
  const { effective } = input;
  if (!effective.enabled || effective.disabled_events.includes(event.event_name)) return disabledOrThrottled(event.event_name, effective);
  if (excludedByScreen(event, effective)) return 'EXCLUDED_SCREEN';
  if (excludedByComponent(event, effective)) return 'EXCLUDED_COMPONENT';
  const essential = isEssential(event.event_name);
  if (!essential && !inSample(event.session_id, effective.sample_rate)) return 'SAMPLED_OUT';
  if (!essential && input.overQuota) return 'QUOTA';
  if (!essential && input.bytes > effective.limits.max_payload_bytes) return 'PAYLOAD';
  const count = used.get(event.session_id) ?? input.sessionCounts.get(event.session_id) ?? 0;
  if (!essential && count >= effective.limits.max_events_per_session) return 'SESSION_CAP';
  used.set(event.session_id, count + 1);
  return null;
}

export function gateEvents(input: GateInput): GateResult {
  const kept: ProductEventDTO[] = [];
  const dropped: Partial<Record<DropReason, number>> = {};
  const used = new Map<string, number>();
  for (const event of input.events) {
    const reason = reasonToDrop(event, input, used);
    if (reason) dropped[reason] = (dropped[reason] ?? 0) + 1;
    else kept.push(event);
  }
  return { kept, dropped };
}
