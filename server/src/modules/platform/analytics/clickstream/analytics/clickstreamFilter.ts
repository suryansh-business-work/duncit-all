import { Types } from 'mongoose';
import { escapeRegExp } from '@utils/regex';
import { eventMatch, productScope, type ProductScope } from '../../product/product.filter';
import { EVENT_REGISTRY, type EventCategory } from '../clickstream.registry';

/**
 * What a Clickstream read covers: the Product period and narrowing (days or
 * from/to, platform, app version) plus the clickstream's own — one person, one
 * session, one screen, one component, some events or one category. Every read
 * in this module builds its Mongo match from here, so a filter means the same
 * on every page and in every MCP tool.
 */
export interface ClickstreamFilterInput {
  days?: number | null;
  from?: string | null;
  to?: string | null;
  platform?: string | null;
  app_version?: string | null;
  user_id?: string | null;
  session_id?: string | null;
  screen_name?: string | null;
  component_id?: string | null;
  event_names?: readonly string[] | null;
  category?: string | null;
  entity_type?: string | null;
  entity_id?: string | null;
  campaign_id?: string | null;
}

export interface ClickstreamScope {
  product: ProductScope;
  input: ClickstreamFilterInput;
}

const MAX_NAMES = 50;

export function clickstreamScope(input: ClickstreamFilterInput | null | undefined, now = new Date()): ClickstreamScope {
  return { product: productScope(input ?? null, now), input: input ?? {} };
}

const idOrNull = (id: string | null | undefined) => (id && Types.ObjectId.isValid(id) && id.length === 24 ? new Types.ObjectId(id) : null);

/** The event names of one registry category. */
export function namesOfCategory(category: string): string[] {
  return EVENT_REGISTRY.filter((entry) => entry.category === (category as EventCategory)).map((entry) => entry.name);
}

function eventNameMatch(input: ClickstreamFilterInput): Record<string, unknown> {
  const names = (input.event_names ?? []).filter(Boolean).slice(0, MAX_NAMES);
  const ofCategory = input.category ? namesOfCategory(input.category) : null;
  if (names.length > 0 && ofCategory) return { event_name: { $in: names.filter((name) => ofCategory.includes(name)) } };
  if (names.length > 0) return { event_name: { $in: names } };
  if (ofCategory) return { event_name: { $in: ofCategory } };
  return {};
}

/** The Mongo match for events of the scope. A user id that is not an id matches nothing. */
export function clickstreamEventMatch(scope: ClickstreamScope, from?: Date, to?: Date): Record<string, unknown> {
  const { input } = scope;
  const match: Record<string, unknown> = { ...eventMatch(scope.product, from, to), ...eventNameMatch(input) };
  if (input.user_id) match.user_id = idOrNull(input.user_id) ?? new Types.ObjectId('000000000000000000000000');
  if (input.session_id) match.session_id = input.session_id.slice(0, 120);
  if (input.screen_name) match.screen_name = input.screen_name.slice(0, 120);
  if (input.component_id) match.element_id = input.component_id.slice(0, 120);
  if (input.entity_type) match['micro.entity_type'] = input.entity_type.slice(0, 40);
  if (input.entity_id) match['micro.entity_id'] = input.entity_id.slice(0, 60);
  if (input.campaign_id) match['micro.campaign_id'] = input.campaign_id.slice(0, 80);
  return match;
}

/** A case-insensitive "contains" on a text field, escaped so a search is never a pattern. */
export const containsText = (text: string) => ({ $regex: escapeRegExp(text.slice(0, 80)), $options: 'i' });

/** One identity per person: the member when signed in, else the device. */
export const identityExpr = { $ifNull: [{ $toString: '$user_id' }, { $concat: ['device:', '$device_id'] }] };

export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;

export function pageOf(page?: number | null, pageSize?: number | null) {
  const size = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.round(pageSize ?? DEFAULT_PAGE_SIZE)));
  const index = Math.max(1, Math.round(page ?? 1));
  return { size, index, skip: (index - 1) * size };
}
