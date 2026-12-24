/**
 * A person's Google Calendar and the Notetaker, against a real database:
 * connecting (only with calendar access and a refresh token, back to the
 * console the person came from), sending the bot on its own to upcoming Meet
 * events once and only in consoles that are on, recording a sync failure, and
 * disconnecting. Google's token and calendar endpoints are stubbed.
 */
import { Types } from 'mongoose';

jest.mock('@modules/platform/mailAutomation/gmail.oauth', () => ({
  ...jest.requireActual('@modules/platform/mailAutomation/gmail.oauth'),
  buildConsentUrl: jest.fn(async () => 'https://accounts.google.com/o/oauth2/v2/auth?x=1'),
  exchangeCode: jest.fn(),
  refreshAccessToken: jest.fn(),
  readIdToken: jest.fn(() => ({ email: 'ravi@duncit.com', sub: 'g-1' })),
  revokeGoogleToken: jest.fn(async () => null),
  verifyOAuthState: jest.fn(),
  oauthStatePurpose: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/social.tokens', () => ({ sealToken: (t: string) => `sealed:${t}`, openToken: (t: string) => t.replace('sealed:', '') }));

import * as oauth from '@modules/platform/mailAutomation/gmail.oauth';
import { UserModel } from '@modules/access/user/user.model';
import { logs } from '@observability/log';
import type { AuthUser, GraphQLContext } from '@context';
import { notetakerResolvers } from '../../graphql/notetaker.resolver';
import { notetakerCalendar, syncAllCalendars, syncCalendar } from '../../notetaker.calendar';
import { NotetakerMeetingModel } from '../../notetaker.model';
import { NOTETAKER_DEFAULTS, NotetakerCalendarModel, NotetakerSettingsModel, type NotetakerCalendarFields } from '../../notetakerSettings.model';
import { OWNER } from '../notetaker.fixtures';

const mocked = oauth as jest.Mocked<typeof oauth>;
const M = notetakerResolvers.Mutation;
const fetchMock = jest.fn();
const realFetch = global.fetch;
const CAL_SCOPE = 'openid https://www.googleapis.com/auth/calendar.events.readonly';

const me: AuthUser = { id: String(OWNER), roles: ['CRM_MANAGER'], email: 'ravi@duncit.com' };
const ctx = (who: AuthUser) => ({ user: who }) as unknown as GraphQLContext;
const errorOf = async (promise: Promise<unknown>) => promise.then(() => null, (e: { message: string; extensions?: { code?: string } }) => e);

const soon = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
const events = (items: unknown[], status = 200) => ({ ok: status < 400, status, json: async () => ({ items }) }) as unknown as Response;

async function connected(auto: string[] = ['CRM']): Promise<NotetakerCalendarFields> {
  await NotetakerCalendarModel.create({ user_id: OWNER, email: 'ravi@duncit.com', refresh_token: 'sealed:rt', auto_join_sources: auto });
  return (await NotetakerCalendarModel.findOne({ user_id: OWNER }).lean<NotetakerCalendarFields>()) as NotetakerCalendarFields;
}

beforeAll(() => {
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});
beforeEach(async () => {
  await NotetakerSettingsModel.create({ key: 'default', values: { ...NOTETAKER_DEFAULTS, enabled: true } });
  await UserModel.collection.insertOne({ _id: OWNER, email: 'ravi@duncit.com' });
  mocked.refreshAccessToken.mockResolvedValue({ access_token: 'at' } as never);
  mocked.oauthStatePurpose.mockReturnValue('notetaker_calendar:CRM');
  mocked.verifyOAuthState.mockReturnValue(String(OWNER));
  mocked.exchangeCode.mockResolvedValue({ scope: CAL_SCOPE, refresh_token: 'rt-new', id_token: 'id' } as never);
});

describe('connecting', () => {
  it('hands out the consent link for the console, read-only calendar scope', async () => {
    expect(await M.connectNotetakerCalendar(null, { source: 'CRM' }, ctx(me))).toBe('https://accounts.google.com/o/oauth2/v2/auth?x=1');
    expect(mocked.buildConsentUrl).toHaveBeenCalledWith(String(OWNER), 'ravi@duncit.com', { scopes: expect.arrayContaining(['https://www.googleapis.com/auth/calendar.events.readonly']), purpose: 'notetaker_calendar:CRM' });
    await notetakerCalendar.connectUrl(String(OWNER), null, 'AI');
    expect(mocked.buildConsentUrl).toHaveBeenLastCalledWith(String(OWNER), undefined, expect.objectContaining({ purpose: 'notetaker_calendar:AI' }));
    expect(await errorOf(Promise.resolve().then(() => M.connectNotetakerCalendar(null, { source: 'AI' }, ctx(me))))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });

  it('stores the sealed token and sends the person back to their console', async () => {
    const url = new URL(await notetakerCalendar.callbackRedirect({ code: 'c', state: 's', denied: '' }));
    expect(url.origin + url.pathname).toBe('https://crm.duncit.com/notetaker');
    expect(url.searchParams.get('connected')).toBe('ravi@duncit.com');
    expect(mocked.verifyOAuthState).toHaveBeenCalledWith('s', 'notetaker_calendar:CRM');
    expect(await NotetakerCalendarModel.findOne({ user_id: OWNER }).lean()).toMatchObject({ email: 'ravi@duncit.com', refresh_token: 'sealed:rt-new', last_error: '' });
  });

  it('reports a cancelled consent, a missing code, an expired state, missing access or token', async () => {
    const outcome = async (query: { code: string; state: string; denied: string }) => new URL(await notetakerCalendar.callbackRedirect(query)).searchParams.get('error');
    expect(await outcome({ code: '', state: 's', denied: 'access_denied' })).toBe('access_denied');
    expect(await outcome({ code: '', state: 's', denied: '' })).toBe('missing_code');
    mocked.verifyOAuthState.mockReturnValueOnce(null);
    expect(await outcome({ code: 'c', state: 's', denied: '' })).toMatch(/expired/);
    mocked.exchangeCode.mockResolvedValueOnce({ scope: 'openid', refresh_token: 'x' } as never);
    expect(await outcome({ code: 'c', state: 's', denied: '' })).toMatch(/Calendar access was not granted/);
    mocked.exchangeCode.mockResolvedValueOnce({ scope: CAL_SCOPE } as never);
    expect(await outcome({ code: 'c', state: 's', denied: '' })).toMatch(/refresh token/);
    mocked.exchangeCode.mockRejectedValueOnce('google down');
    expect(await outcome({ code: 'c', state: 's', denied: '' })).toBe('google down');
    expect(await NotetakerCalendarModel.countDocuments()).toBe(0);
  });

  it('falls back to the AI console for a state that is no calendar one', async () => {
    mocked.oauthStatePurpose.mockReturnValueOnce(null);
    expect(await notetakerCalendar.callbackRedirect({ code: '', state: 'x', denied: 'access_denied' })).toBe('https://ai.duncit.com/notetaker?error=access_denied');
  });

  it('disconnects, revoking at Google, and says so when nothing was connected', async () => {
    expect(await M.disconnectNotetakerCalendar(null, null, ctx(me))).toBe(false);
    await connected();
    mocked.revokeGoogleToken.mockResolvedValueOnce('Google answered 400');
    const warn = jest.spyOn(logs.server, 'warn');
    expect(await M.disconnectNotetakerCalendar(null, null, ctx(me))).toBe(true);
    expect(mocked.revokeGoogleToken).toHaveBeenCalledWith('rt');
    expect(warn).toHaveBeenCalledWith('notetaker', 'calendar-revoke', expect.objectContaining({ problem: 'Google answered 400' }));
    expect(await NotetakerCalendarModel.countDocuments()).toBe(0);
    await connected();
    warn.mockClear();
    expect(await M.disconnectNotetakerCalendar(null, null, ctx(me))).toBe(true);
    expect(warn).not.toHaveBeenCalled();
    expect(await errorOf(Promise.resolve().then(() => M.disconnectNotetakerCalendar(null, null, ctx({ ...me, roles: ['MEMBER'] }))))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });
});

describe('auto-join and sync', () => {
  it('needs a connected calendar to switch auto-join or sync', async () => {
    expect(await errorOf(M.setNotetakerCalendarAutoJoin(null, { source: 'CRM', enabled: true }, ctx(me)))).toMatchObject({ message: 'Connect your Google Calendar first.' });
    expect(await errorOf(Promise.resolve().then(() => M.syncNotetakerCalendar(null, { source: 'CRM' }, ctx(me))))).toMatchObject({ message: 'Connect your Google Calendar first.' });
  });

  it('switches auto-join per console and shows it', async () => {
    await connected([]);
    expect(await M.setNotetakerCalendarAutoJoin(null, { source: 'CRM', enabled: true }, ctx(me))).toMatchObject({ calendar_connected: true, calendar_email: 'ravi@duncit.com', calendar_auto_join: true });
    expect((await M.setNotetakerCalendarAutoJoin(null, { source: 'CRM', enabled: false }, ctx(me))).calendar_auto_join).toBe(false);
  });

  it('adds each upcoming Meet event once, under the person and console, and skips the rest', async () => {
    await connected();
    fetchMock.mockResolvedValue(
      events([
        { id: 'e1', summary: 'Pitch', hangoutLink: 'https://meet.google.com/abc-defg-hij', start: { dateTime: soon(30) } },
        { id: 'e2', hangoutLink: 'https://meet.google.com/xyz-abcd-efg', start: { dateTime: soon(90) } },
        { id: 'e3', status: 'cancelled', hangoutLink: 'https://meet.google.com/abc-defg-hij', start: { dateTime: soon(10) } },
        { id: 'e4', summary: 'Zoom', start: { dateTime: soon(10) } },
        { id: 'e5', hangoutLink: 'https://meet.google.com/abc-defg-hij', start: { date: '2026-12-25' } },
        { hangoutLink: 'https://meet.google.com/abc-defg-hij', start: { dateTime: soon(10) } },
      ])
    );
    expect(await M.syncNotetakerCalendar(null, { source: 'CRM' }, ctx(me))).toBe(2);
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/^https:\/\/www\.googleapis\.com\/calendar\/v3\/calendars\/primary\/events\?timeMin=.*singleEvents=true/);
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ Authorization: 'Bearer at' });
    const rows = await NotetakerMeetingModel.find().sort({ scheduled_at: 1 }).lean();
    expect(rows.map((r) => [r.title, r.source, r.status, r.calendar_event_id, r.owner_name, r.bot_name])).toEqual([
      ['Pitch', 'CRM', 'SCHEDULED', 'e1', 'ravi@duncit.com', 'Duncit CRM Note Taker'],
      ['Calendar meeting', 'CRM', 'SCHEDULED', 'e2', 'ravi@duncit.com', 'Duncit CRM Note Taker'],
    ]);
    expect(rows[0]).toMatchObject({ auto_join: true, consent_confirmed_by: String(OWNER), events: [expect.objectContaining({ action: 'CALENDAR_ADDED', by: 'calendar' })] });
    expect(await syncAllCalendars()).toBe(0);
    expect(await NotetakerMeetingModel.countDocuments()).toBe(2);
    expect((await NotetakerCalendarModel.findOne().lean())?.last_synced_at).toBeInstanceOf(Date);
  });

  it('gives a calendar meeting the language of its console', async () => {
    await NotetakerSettingsModel.deleteMany({});
    await NotetakerSettingsModel.create({ key: 'default', values: { ...NOTETAKER_DEFAULTS, enabled: true, sources: NOTETAKER_DEFAULTS.sources.map((s) => (s.source === 'CRM' ? { ...s, language: 'ta' } : s)) } });
    await connected();
    fetchMock.mockResolvedValue(events([{ id: 'e1', summary: 'Pitch', hangoutLink: 'https://meet.google.com/abc-defg-hij', start: { dateTime: soon(30) } }]));
    await M.syncNotetakerCalendar(null, { source: 'CRM' }, ctx(me));
    expect((await NotetakerMeetingModel.findOne().lean())?.language).toBe('ta');
  });

  it('names the owner from their profile', async () => {
    await UserModel.collection.updateOne({ _id: OWNER }, { $set: { profile: { first_name: 'Ravi', last_name: 'K' } } });
    await connected();
    fetchMock.mockResolvedValue(events([{ id: 'e1', hangoutLink: 'https://meet.google.com/abc-defg-hij', start: { dateTime: soon(5) } }]));
    await syncAllCalendars();
    expect((await NotetakerMeetingModel.findOne().lean())?.owner_name).toBe('Ravi K');
  });

  it('reads nothing while auto-join is off everywhere or its console is switched off', async () => {
    const none = await connected([]);
    expect(await syncCalendar(none)).toBe(0);
    await NotetakerSettingsModel.updateOne({ key: 'default' }, { $set: { 'values.enabled': false } });
    expect(await syncCalendar({ ...none, auto_join_sources: ['CRM'] })).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('records why a sync failed and carries on', async () => {
    const cal = await connected();
    fetchMock.mockResolvedValueOnce(events([], 403));
    const error = jest.spyOn(logs.server, 'error');
    expect(await syncCalendar(cal)).toBe(0);
    expect((await NotetakerCalendarModel.findOne().lean())?.last_error).toBe('Google Calendar answered 403');
    expect(error).toHaveBeenCalledWith('notetaker', 'calendar-sync', expect.objectContaining({ user_id: String(OWNER) }));
    mocked.refreshAccessToken.mockRejectedValueOnce('invalid_grant');
    await syncCalendar(cal);
    expect((await NotetakerCalendarModel.findOne().lean())?.last_error).toBe('invalid_grant');
    fetchMock.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({}) } as unknown as Response);
    expect(await syncCalendar(cal)).toBe(0);
    expect(new Types.ObjectId(String(OWNER)).equals(cal.user_id)).toBe(true);
  });
});
