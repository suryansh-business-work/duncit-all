/**
 * What one Google Calendar event means for the meetings it made: a new one is
 * added, a moved or renamed one is updated while the bot has not gone, and a
 * cancelled or declined one is cancelled. A meeting a person cancelled by hand
 * stays cancelled.
 */
import { MEET_URL, NOTETAKER_SOURCES, type NotetakerSource } from './notetaker.constants';
import { NotetakerMeetingModel } from './notetaker.model';
import type { NotetakerCalendarFields } from './notetakerSettings.model';
import type { notetakerSettingsService } from './notetakerSettings.service';
import { event } from './notetaker.events';

export interface GoogleEvent {
  id?: string;
  status?: string;
  summary?: string;
  hangoutLink?: string;
  start?: { dateTime?: string };
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
  attendees?: { self?: boolean; responseStatus?: string }[];
}

/** The Meet link of a calendar event, when it has one the bot can join. */
export function meetLinkOf(item: GoogleEvent): string {
  const video = item.conferenceData?.entryPoints?.find((point) => point.entryPointType === 'video')?.uri;
  const link = item.hangoutLink || video || '';
  return MEET_URL.test(link) ? link : '';
}

const declined = (item: GoogleEvent): boolean => item.attendees?.some((attendee) => attendee.self && attendee.responseStatus === 'declined') ?? false;

export interface SyncContext {
  calendar: NotetakerCalendarFields;
  sources: readonly NotetakerSource[];
  settings: Awaited<ReturnType<typeof notetakerSettingsService.get>>;
  ownerName: string;
  now: Date;
}

/** The event is gone, declined or has no Meet link any more: the bot does not go. */
export async function cancelEvent({ calendar }: Pick<SyncContext, 'calendar'>, eventId: string): Promise<void> {
  await NotetakerMeetingModel.updateMany(
    { owner_id: calendar.user_id, calendar_event_id: eventId, status: { $in: ['SCHEDULED', 'QUEUED'] } },
    { $set: { status: 'CANCELLED', calendar_cancelled: true }, $push: { events: event('CALENDAR_CANCELLED', 'calendar') } }
  );
}

/** Bring one console's meeting for this event up to date; 1 when it was added. */
async function keepMeeting(context: SyncContext, source: NotetakerSource, id: string, fields: { title: string; meeting_url: string; scheduled_at: Date }): Promise<number> {
  const { calendar, settings, ownerName, now } = context;
  const row = settings.sources[NOTETAKER_SOURCES.indexOf(source)];
  const key = { owner_id: calendar.user_id, source, calendar_event_id: id };
  const added = await NotetakerMeetingModel.updateOne(
    key,
    {
      $setOnInsert: {
        ...key,
        ...fields,
        bot_name: row.bot_name,
        status: 'SCHEDULED',
        auto_join: true,
        language: row.language || settings.default_language,
        owner_name: ownerName,
        // Turning auto-join on is the owner's confirmation for their calendar meetings.
        consent_confirmed_by: String(calendar.user_id),
        consent_confirmed_at: now,
        events: [event('CALENDAR_ADDED', 'calendar')],
      },
    },
    { upsert: true }
  );
  if (added.upsertedCount) return 1;
  // Accepted again, or put back: only what the calendar cancelled comes back.
  await NotetakerMeetingModel.updateOne(
    { ...key, status: 'CANCELLED', calendar_cancelled: true },
    { $set: { ...fields, status: 'SCHEDULED', calendar_cancelled: false }, $push: { events: event('CALENDAR_UPDATED', 'calendar') } }
  );
  await NotetakerMeetingModel.updateOne(
    { ...key, status: 'SCHEDULED', $or: Object.entries(fields).map(([name, value]) => ({ [name]: { $ne: value } })) },
    { $set: { ...fields, login_checked_at: null }, $push: { events: event('CALENDAR_UPDATED', 'calendar') } }
  );
  return 0;
}

/** One event into every console the person turned auto-join on in. Returns how many meetings were added. */
export async function applyEvent(context: SyncContext, item: GoogleEvent): Promise<number> {
  const id = item.id;
  if (!id) return 0;
  const meetingUrl = meetLinkOf(item);
  if (item.status === 'cancelled' || declined(item) || !meetingUrl) {
    await cancelEvent(context, id);
    return 0;
  }
  if (!item.start?.dateTime) return 0;
  const fields = { title: (item.summary || 'Calendar meeting').slice(0, 200), meeting_url: meetingUrl, scheduled_at: new Date(item.start.dateTime) };
  let added = 0;
  for (const source of context.sources) added += await keepMeeting(context, source, id, fields);
  return added;
}
