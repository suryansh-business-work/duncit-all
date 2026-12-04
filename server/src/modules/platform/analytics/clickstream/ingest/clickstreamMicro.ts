import { z } from 'zod';
import { redactText } from '../../analytics.privacy';

/**
 * The micro-level fields an event may carry beside the taxonomy fields
 * (spec §4): where on the screen, which component inside which, how far
 * scrolled, how visible, which entity, which campaign, how it went, on what
 * network. Every field is optional — an old build sends none and is stored as
 * before — and stored under `micro` only when present, so a plain screen view
 * costs nothing extra.
 *
 * Coordinates are normalized so one heatmap fits every device size of the same
 * layout: `x` is 0–1 across the viewport; `y` is measured in viewport heights
 * from the top of the page or screen content (0.5 = half way down the first
 * screen, 2.5 = half way down the third), up to 10, so long scrolling pages
 * keep their shape. Values a member typed are never among them.
 */

const unit = z.number().min(0).max(1).nullable().optional();
const pixels = z.number().int().min(0).max(100_000).nullable().optional();
const percent = z.number().min(0).max(100).nullable().optional();
const short = (max: number) => z.string().trim().max(max).nullable().optional();

export const MICRO_FIELDS = {
  schema_version: z.number().int().min(1).max(100).nullable().optional(),
  sequence: z.number().int().min(0).max(10_000_000).nullable().optional(),
  config_version: z.number().int().min(0).max(10_000_000).nullable().optional(),
  correlation_id: short(80),
  trace_id: short(80),
  build_number: short(40),
  device_model: short(80),
  browser: short(60),
  screen_w: pixels,
  screen_h: pixels,
  viewport_w: pixels,
  viewport_h: pixels,
  pixel_ratio: z.number().min(0.5).max(6).nullable().optional(),
  orientation: z.enum(['portrait', 'landscape']).nullable().optional(),
  layout_version: short(60),
  parent_component_id: short(120),
  component_position: z.number().int().min(0).max(100_000).nullable().optional(),
  component_x: unit,
  component_y: unit,
  component_w: unit,
  component_h: unit,
  x: unit,
  y: z.number().min(0).max(10).nullable().optional(),
  scroll_container: short(120),
  scroll_y: pixels,
  scroll_depth: percent,
  max_scroll_depth: percent,
  scroll_velocity: z.number().min(0).max(1_000_000).nullable().optional(),
  scroll_direction: z.enum(['up', 'down', 'left', 'right']).nullable().optional(),
  visibility_pct: percent,
  entity_type: short(40),
  entity_id: short(60),
  list_position: z.number().int().min(0).max(100_000).nullable().optional(),
  campaign_id: short(80),
  utm_source: short(80),
  utm_medium: short(80),
  utm_campaign: short(120),
  nav_source: short(60),
  flag_context: short(300),
  action_status: z.enum(['success', 'failure', 'cancelled', 'pending']).nullable().optional(),
  error_code: short(80),
  error_message: short(300),
  network_type: z.enum(['wifi', 'cellular', 'ethernet', 'offline', 'unknown']).nullable().optional(),
} as const;

export type MicroInput = { [K in keyof typeof MICRO_FIELDS]?: z.infer<(typeof MICRO_FIELDS)[K]> };

/** Fields only kept while the Network Metadata switch is on, and swept after its own retention. */
export const NETWORK_FIELDS: readonly (keyof MicroInput)[] = ['network_type'];

/** Fields that place a touch on the screen — what a heatmap needs, and what Heatmap Raw retention removes. */
export const POSITION_FIELDS: readonly (keyof MicroInput)[] = ['x', 'y', 'component_x', 'component_y', 'component_w', 'component_h', 'scroll_y'];

/** Free text that could hold something a person wrote: redacted like every other text. */
const TEXT_FIELDS: readonly (keyof MicroInput)[] = ['error_message'];

/**
 * The `micro` sub-document for one event: only present fields, text redacted,
 * network fields dropped unless their switch is on. Null when nothing is left.
 */
export function microDocument(event: MicroInput, options: { network: boolean }): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(MICRO_FIELDS) as (keyof MicroInput)[]) {
    const value = event[key];
    if (value === undefined || value === null || value === '') continue;
    if (!options.network && NETWORK_FIELDS.includes(key)) continue;
    out[key] = TEXT_FIELDS.includes(key) ? redactText(String(value), 300) : value;
  }
  return Object.keys(out).length > 0 ? out : null;
}
