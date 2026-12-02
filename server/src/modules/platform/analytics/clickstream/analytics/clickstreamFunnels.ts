import { Types } from 'mongoose';
import { escapeRegExp } from '@utils/regex';
import { AppEventModel } from '../../appEvent.model';
import { AppSessionModel } from '../../appSession.model';
import { scopePeriod, sessionMatch } from '../../product/product.filter';
import { outcomeOccurrences } from '../../product/product.outcomes';
import { clickstreamEventMatch, identityExpr, type ClickstreamScope } from './clickstreamFilter';
import { distinctCount } from './clickstreamOverview';

/**
 * Drop-off and adoption. Drop-off by screen is where sessions end; booking
 * drop-off is a booking started on the device with no pod joined on the server
 * within two hours — the server's record decides, never a click.
 */

const BOOKING_WINDOW_MS = 2 * 3_600_000;
const MAX_BOOKINGS = 5_000;

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

async function screenDropoff(scope: ClickstreamScope, limit: number) {
  const [exits, reached] = await Promise.all([
    AppSessionModel.aggregate<{ _id: string; count: number }>([
      { $match: { ...sessionMatch(scope.product), exit_screen: { $ne: '' } } },
      { $group: { _id: '$exit_screen', count: { $sum: 1 } } },
    ]),
    AppEventModel.aggregate<{ _id: string; sessions: number }>([
      { $match: { ...clickstreamEventMatch(scope), event_name: 'screen_view' } },
      { $group: { _id: { screen: '$screen_name', session: '$session_id' } } },
      { $group: { _id: '$_id.screen', sessions: { $sum: 1 } } },
    ]).allowDiskUse(true),
  ]);
  const exitsBy = new Map(exits.map((row) => [row._id, row.count]));
  return reached
    .map((row) => ({ screen_name: row._id, sessions: row.sessions, exits: exitsBy.get(row._id) ?? 0, exit_rate: ratio(exitsBy.get(row._id) ?? 0, row.sessions) }))
    .filter((row) => row.screen_name)
    .sort((a, b) => b.exits - a.exits)
    .slice(0, limit);
}

/** Bookings started and not completed: grouped by the screen the session ended on. */
async function bookingDropoff(scope: ClickstreamScope) {
  const starts = await AppEventModel.find({ ...clickstreamEventMatch(scope), event_name: 'pod_booking_started', user_id: { $ne: null } })
    .sort({ occurred_at: -1 })
    .limit(MAX_BOOKINGS)
    .select('user_id session_id occurred_at')
    .lean<{ user_id: Types.ObjectId; session_id: string; occurred_at: Date }[]>();
  if (starts.length === 0) return { started: 0, completed: 0, abandoned: 0, by_exit_screen: [] };
  const joined = await outcomeOccurrences(
    'POD_JOINED',
    { from: scope.product.window.from, to: new Date(scope.product.window.to.getTime() + BOOKING_WINDOW_MS) },
    [...new Set(starts.map((row) => String(row.user_id)))].map((id) => new Types.ObjectId(id))
  );
  const joinsBy = new Map<string, Date[]>();
  for (const row of joined) joinsBy.set(row.user, [...(joinsBy.get(row.user) ?? []), row.at]);
  const completedAt = (start: (typeof starts)[number]) =>
    (joinsBy.get(String(start.user_id)) ?? []).some((at) => at >= start.occurred_at && at.getTime() - start.occurred_at.getTime() <= BOOKING_WINDOW_MS);
  const abandoned = starts.filter((start) => !completedAt(start));
  const exits = await AppSessionModel.find({ session_id: { $in: abandoned.map((row) => row.session_id) } }).select('exit_screen').lean();
  const byScreen = new Map<string, number>();
  for (const session of exits) byScreen.set(session.exit_screen || '(unknown)', (byScreen.get(session.exit_screen || '(unknown)') ?? 0) + 1);
  return {
    started: starts.length,
    completed: starts.length - abandoned.length,
    abandoned: abandoned.length,
    by_exit_screen: [...byScreen.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count),
  };
}

export async function dropoffAnalysis(scope: ClickstreamScope, limit = 30) {
  const [screens, booking] = await Promise.all([screenDropoff(scope, Math.min(Math.max(limit, 1), 100)), bookingDropoff(scope)]);
  return { period: scopePeriod(scope.product), screens, booking };
}

/**
 * Product features as the screens and events that use them. A feature is
 * adopted by a person who opened one of its screens or sent one of its events
 * in the period.
 */
export const PRODUCT_FEATURES: ReadonlyArray<{ key: string; screens: readonly string[]; events: readonly string[] }> = [
  { key: 'pods', screens: ['PodDetails', '/pods'], events: ['pod_viewed', 'pod_booking_started'] },
  { key: 'clubs', screens: ['ClubDetails', '/clubs'], events: ['club_viewed', 'club_followed'] },
  { key: 'hosts', screens: ['HostDetails', '/hosts'], events: ['host_viewed'] },
  { key: 'venues', screens: ['VenueDetails', '/venues'], events: ['venue_viewed'] },
  { key: 'search', screens: ['Search', '/search'], events: ['search_performed'] },
  { key: 'wallet', screens: ['Wallet', '/host/wallet'], events: ['wallet_viewed'] },
  { key: 'duncit_coins', screens: ['DuncitCoin', '/duncit-coin'], events: ['coins_viewed'] },
  { key: 'pod_shop', screens: ['Shop', '/shop'], events: ['shop_product_viewed'] },
  { key: 'pod_rentals', screens: ['Rentals', '/rentals'], events: ['rental_viewed'] },
  { key: 'gift_cards', screens: ['GiftCards', '/gift-cards'], events: [] },
  { key: 'ask_duncit', screens: ['AskDuncit', '/ask-duncit'], events: ['ask_duncit_asked'] },
  { key: 'notifications', screens: ['Notifications', '/notifications'], events: ['notification_opened'] },
  { key: 'occasions', screens: ['Occasions', '/occasions'], events: ['occasion_viewed'] },
  { key: 'crm_leads', screens: ['Leads', 'LeadDetail'], events: ['crm_lead_viewed', 'crm_lead_created'] },
  { key: 'crm_calls', screens: ['Dialer', 'Calls'], events: ['crm_call_logged'] },
  { key: 'crm_tasks', screens: ['Reminders', 'Tasks'], events: ['crm_task_completed', 'crm_followup_scheduled'] },
];

const UNDERUSED_SHARE = 0.05;

export async function featureAdoption(scope: ClickstreamScope) {
  const base = clickstreamEventMatch(scope);
  const active = await distinctCount(base, identityExpr);
  const features = await Promise.all(
    PRODUCT_FEATURES.map(async (feature) => {
      const screenMatch = feature.screens.map((screen) => (screen.startsWith('/') ? { screen_name: { $regex: `^${escapeRegExp(screen)}` } } : { screen_name: screen }));
      const users = await distinctCount({ ...base, $or: [...screenMatch, ...(feature.events.length ? [{ event_name: { $in: feature.events } }] : [])] }, identityExpr);
      return { key: feature.key, users, adoption: ratio(users, active), underutilized: active > 0 && ratio(users, active) < UNDERUSED_SHARE };
    })
  );
  return { period: scopePeriod(scope.product), active_users: active, features: features.sort((a, b) => b.adoption - a.adoption) };
}
