import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { getUrlConfigs } from '@config/url-configs';
import { openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import { UserModel } from '@modules/access/user/user.model';
import {
  buildConsentUrl,
  exchangeCode,
  oauthStatePurpose,
  readIdToken,
  refreshAccessToken,
  revokeGoogleToken,
  trimTrailingSlash,
  verifyOAuthState,
} from '@modules/platform/mailAutomation/gmail.oauth';
import { logs } from '@observability/log';
import { CALENDAR_PURPOSE, CALENDAR_SCOPES, CONSOLE_URL_KEY, NOTETAKER_SOURCES, type NotetakerSource } from './notetaker.constants';
import { NotetakerMeetingModel } from './notetaker.model';
import { NotetakerCalendarModel, type NotetakerCalendarFields } from './notetakerSettings.model';
import { notetakerSettingsService } from './notetakerSettings.service';
import { applyEvent, cancelEvent, type GoogleEvent, type SyncContext } from './notetaker.calendar.events';

export { meetLinkOf } from './notetaker.calendar.events';

/**
 * A person's Google Calendar (read only), so the bot can go to their Meet
 * meetings on its own. Connected with the Tech portal's Google OAuth client and
 * the callback Mail Automation registered; the signed state carries the console
 * the person came from, so the callback can send them back there.
 */

const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const LOOK_AHEAD_MS = 24 * 60 * 60 * 1000;
const PAGE_PATH = '/notetaker';
const CALENDAR_EVENTS_SCOPE = 'https://www.googleapis.com/auth/calendar.events.readonly';

const purposeFor = (source: NotetakerSource) => `${CALENDAR_PURPOSE}:${source}`;

/** The console a signed calendar state was started from, or null when the state is not a calendar one. */
export function calendarSource(purpose: string | null): NotetakerSource | null {
  const prefix = `${CALENDAR_PURPOSE}:`;
  if (!purpose?.startsWith(prefix)) return null;
  const source = purpose.slice(prefix.length);
  return NOTETAKER_SOURCES.find((s) => s === source) ?? null;
}

/** The name a meeting shows as its owner. */
export async function ownerName(userId: Types.ObjectId): Promise<string> {
  const user = await UserModel.findById(userId).select('profile.first_name profile.last_name email').lean<{ profile?: { first_name?: string; last_name?: string }; email?: string }>();
  const name = [user?.profile?.first_name, user?.profile?.last_name].filter(Boolean).join(' ');
  return name || user?.email || '';
}

const askCalendar = (url: string, accessToken: string): Promise<Response> => fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000) });

async function upcomingEvents(accessToken: string, now: Date): Promise<GoogleEvent[]> {
  const params = new URLSearchParams({
    timeMin: now.toISOString(),
    timeMax: new Date(now.getTime() + LOOK_AHEAD_MS).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    // Cancelled events are asked for too: their meetings have to be cancelled.
    showDeleted: 'true',
    maxResults: '250',
  });
  const res = await askCalendar(`${EVENTS_URL}?${params.toString()}`, accessToken);
  if (!res.ok) throw new Error(`Google Calendar answered ${res.status}`);
  const body = (await res.json()) as { items?: GoogleEvent[] };
  return body.items ?? [];
}

/**
 * A scheduled meeting whose event is no longer in the next day's list moved
 * further away or was removed: ask about that one event.
 */
async function checkMissing(context: SyncContext, accessToken: string, seen: ReadonlySet<string>): Promise<void> {
  const { calendar, now } = context;
  const ids: string[] = await NotetakerMeetingModel.distinct('calendar_event_id', {
    owner_id: calendar.user_id,
    status: 'SCHEDULED',
    calendar_event_id: { $gt: '' },
    scheduled_at: { $gte: now, $lte: new Date(now.getTime() + LOOK_AHEAD_MS) },
  });
  for (const id of ids.filter((found) => !seen.has(found))) {
    const res = await askCalendar(`${EVENTS_URL}/${encodeURIComponent(id)}`, accessToken);
    if (res.status === 404 || res.status === 410) await cancelEvent(context, id);
    else if (res.ok) await applyEvent(context, (await res.json()) as GoogleEvent);
  }
}

/** One person's calendar, kept in step per console they turned auto-join on in. Returns how many meetings were added. */
export async function syncCalendar(calendar: NotetakerCalendarFields, now = new Date()): Promise<number> {
  const live: NotetakerSource[] = [];
  for (const source of calendar.auto_join_sources) {
    if ((await notetakerSettingsService.source(source)).on) live.push(source);
  }
  if (!live.length) return 0;
  try {
    const { access_token } = await refreshAccessToken(openToken(calendar.refresh_token));
    const items = await upcomingEvents(access_token, now);
    const context: SyncContext = { calendar, sources: live, settings: await notetakerSettingsService.get(), ownerName: await ownerName(calendar.user_id), now };
    let added = 0;
    for (const item of items) added += await applyEvent(context, item);
    await checkMissing(context, access_token, new Set(items.map((item) => item.id ?? '')));
    await NotetakerCalendarModel.updateOne({ user_id: calendar.user_id }, { $set: { last_synced_at: now, last_error: '' } });
    return added;
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 500);
    await NotetakerCalendarModel.updateOne({ user_id: calendar.user_id }, { $set: { last_error: message } });
    logs.server.error('notetaker', 'calendar-sync', { error, user_id: String(calendar.user_id) });
    return 0;
  }
}

/** Every connected calendar with auto-join on somewhere. */
export async function syncAllCalendars(now = new Date()): Promise<number> {
  const calendars = await NotetakerCalendarModel.find({ 'auto_join_sources.0': { $exists: true } }).lean<NotetakerCalendarFields[]>();
  let added = 0;
  for (const calendar of calendars) added += await syncCalendar(calendar, now);
  return added;
}

const fail = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

export const notetakerCalendar = {
  async get(userId: string) {
    return NotetakerCalendarModel.findOne({ user_id: new Types.ObjectId(userId) }).lean<NotetakerCalendarFields>();
  },

  /** The Google consent screen for this person's calendar, returning to the console they asked from. */
  connectUrl(userId: string, email: string | null | undefined, source: NotetakerSource): Promise<string> {
    return buildConsentUrl(userId, email ?? undefined, { scopes: CALENDAR_SCOPES, purpose: purposeFor(source) });
  },

  async completeConnect(code: string, state: string, source: NotetakerSource): Promise<string> {
    const userId = verifyOAuthState(state, purposeFor(source));
    if (!userId) throw new Error('This Google sign-in expired or was not started from the Notetaker page. Try Connect Google Calendar again.');
    const tokens = await exchangeCode(code);
    if (!tokens.scope.split(' ').includes(CALENDAR_EVENTS_SCOPE)) {
      throw new Error('Calendar access was not granted. Connect again and allow Duncit to see your calendar events.');
    }
    if (!tokens.refresh_token) throw new Error('Google did not return a refresh token. Remove Duncit from the Google account’s third-party access, then connect again.');
    const { email } = readIdToken(tokens.id_token);
    await NotetakerCalendarModel.updateOne(
      { user_id: new Types.ObjectId(userId) },
      { $set: { email, refresh_token: sealToken(tokens.refresh_token), last_error: '' } },
      { upsert: true }
    );
    logs.server.info('notetaker', 'calendar-connect', { by: userId, source });
    return email;
  },

  /** Where the OAuth callback sends the browser: the console's Notetaker page, with the outcome in the query. */
  async callbackRedirect(query: { code: string; state: string; denied: string }): Promise<string> {
    // The router only sends calendar states here, so the source is always known.
    const source = calendarSource(oauthStatePurpose(query.state)) ?? 'AI';
    const destination = new URL(`${trimTrailingSlash((await getUrlConfigs())[CONSOLE_URL_KEY[source]])}${PAGE_PATH}`);
    if (query.denied || !query.code) {
      destination.searchParams.set('error', query.denied || 'missing_code');
      return destination.toString();
    }
    try {
      destination.searchParams.set('connected', await this.completeConnect(query.code, query.state, source));
    } catch (error) {
      logs.server.error('notetaker', 'calendar-connect', { error, msg: 'could not complete the Google Calendar connection' });
      destination.searchParams.set('error', (error instanceof Error ? error.message : String(error)).slice(0, 700));
    }
    return destination.toString();
  },

  /** Forget the calendar and ask Google to revoke the token. Meetings already added stay. */
  async disconnect(userId: string): Promise<boolean> {
    const calendar = await this.get(userId);
    if (!calendar) return false;
    const problem = await revokeGoogleToken(openToken(calendar.refresh_token));
    if (problem) logs.server.warn('notetaker', 'calendar-revoke', { by: userId, problem });
    await NotetakerCalendarModel.deleteOne({ user_id: calendar.user_id });
    return true;
  },

  async setAutoJoin(userId: string, source: NotetakerSource, enabled: boolean): Promise<boolean> {
    const calendar = await this.get(userId);
    if (!calendar) throw fail('Connect your Google Calendar first.');
    const change = enabled ? { $addToSet: { auto_join_sources: source } } : { $pull: { auto_join_sources: source } };
    await NotetakerCalendarModel.updateOne({ user_id: calendar.user_id }, change);
    return enabled;
  },

  /** Read this person's calendar now; how many meetings it added. */
  async syncNow(userId: string): Promise<number> {
    const calendar = await this.get(userId);
    if (!calendar) throw fail('Connect your Google Calendar first.');
    return syncCalendar(calendar);
  },
};
