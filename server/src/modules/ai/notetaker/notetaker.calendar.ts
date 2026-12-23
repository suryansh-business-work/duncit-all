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
import { CALENDAR_PURPOSE, CALENDAR_SCOPES, MEET_URL, NOTETAKER_SOURCES, type NotetakerSource } from './notetaker.constants';
import { NotetakerMeetingModel } from './notetaker.model';
import { NotetakerCalendarModel, type NotetakerCalendarFields } from './notetakerSettings.model';
import { notetakerSettingsService } from './notetakerSettings.service';
import { event } from './notetaker.events';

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

const CONSOLE_URL: Record<NotetakerSource, 'aiUrl' | 'crmUrl' | 'onboardingUrl' | 'employeeUrl'> = {
  AI: 'aiUrl',
  CRM: 'crmUrl',
  ONBOARDING: 'onboardingUrl',
  EMPLOYEE: 'employeeUrl',
};

const purposeFor = (source: NotetakerSource) => `${CALENDAR_PURPOSE}:${source}`;

/** The console a signed calendar state was started from, or null when the state is not a calendar one. */
export function calendarSource(purpose: string | null): NotetakerSource | null {
  const prefix = `${CALENDAR_PURPOSE}:`;
  if (!purpose?.startsWith(prefix)) return null;
  const source = purpose.slice(prefix.length);
  return NOTETAKER_SOURCES.find((s) => s === source) ?? null;
}

interface GoogleEvent {
  id?: string;
  status?: string;
  summary?: string;
  hangoutLink?: string;
  start?: { dateTime?: string };
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
}

/** The Meet link of a calendar event, when it has one the bot can join. */
export function meetLinkOf(item: GoogleEvent): string {
  const video = item.conferenceData?.entryPoints?.find((point) => point.entryPointType === 'video')?.uri;
  const link = item.hangoutLink || video || '';
  return MEET_URL.test(link) ? link : '';
}

/** The name a meeting shows as its owner. */
export async function ownerName(userId: Types.ObjectId): Promise<string> {
  const user = await UserModel.findById(userId).select('profile.first_name profile.last_name email').lean<{ profile?: { first_name?: string; last_name?: string }; email?: string }>();
  const name = [user?.profile?.first_name, user?.profile?.last_name].filter(Boolean).join(' ');
  return name || user?.email || '';
}

async function upcomingEvents(refreshToken: string, now: Date): Promise<GoogleEvent[]> {
  const { access_token } = await refreshAccessToken(refreshToken);
  const params = new URLSearchParams({
    timeMin: now.toISOString(),
    timeMax: new Date(now.getTime() + LOOK_AHEAD_MS).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '50',
  });
  const res = await fetch(`${EVENTS_URL}?${params.toString()}`, { headers: { Authorization: `Bearer ${access_token}` }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`Google Calendar answered ${res.status}`);
  const body = (await res.json()) as { items?: GoogleEvent[] };
  return body.items ?? [];
}

/** One person's calendar: a SCHEDULED meeting per upcoming Meet event, per console they turned auto-join on in. Returns how many were added. */
export async function syncCalendar(calendar: NotetakerCalendarFields, now = new Date()): Promise<number> {
  const live: NotetakerSource[] = [];
  for (const source of calendar.auto_join_sources) {
    if ((await notetakerSettingsService.source(source)).on) live.push(source);
  }
  if (!live.length) return 0;
  try {
    const items = await upcomingEvents(openToken(calendar.refresh_token), now);
    const settings = await notetakerSettingsService.get();
    const name = await ownerName(calendar.user_id);
    let added = 0;
    for (const item of items) {
      const meetingUrl = meetLinkOf(item);
      if (!item.id || item.status === 'cancelled' || !meetingUrl || !item.start?.dateTime) continue;
      for (const source of live) {
        const row = settings.sources[NOTETAKER_SOURCES.indexOf(source)];
        const result = await NotetakerMeetingModel.updateOne(
          { owner_id: calendar.user_id, source, calendar_event_id: item.id },
          {
            $setOnInsert: {
              source,
              title: (item.summary || 'Calendar meeting').slice(0, 200),
              meeting_url: meetingUrl,
              bot_name: row.bot_name,
              status: 'SCHEDULED',
              auto_join: true,
              scheduled_at: new Date(item.start.dateTime),
              language: settings.default_language,
              owner_id: calendar.user_id,
              owner_name: name,
              // Turning auto-join on is the owner's confirmation for their calendar meetings.
              consent_confirmed_by: String(calendar.user_id),
              consent_confirmed_at: now,
              calendar_event_id: item.id,
              events: [event('CALENDAR_ADDED', 'calendar')],
            },
          },
          { upsert: true }
        );
        added += result.upsertedCount;
      }
    }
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
    const destination = new URL(`${trimTrailingSlash((await getUrlConfigs())[CONSOLE_URL[source]])}${PAGE_PATH}`);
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
