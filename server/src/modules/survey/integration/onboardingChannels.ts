import { Types } from 'mongoose';
import {
  AISENSY_REPLACED,
  EMAIL_EVENTS,
  ONBOARDING_EVENTS,
  OPENWA_EVENTS,
  isOnboardingEvent,
  type OnboardingEvent,
} from './onboardingIntegration.constants';
import { OnboardingChannelSettingsModel, type EventChannelRow } from './onboardingIntegration.model';

/**
 * Event → channel mapping. Email stays exactly as the email system sends it
 * today (catalogue templates, recipients, rules). OpenWA is OFF for every event
 * until onboarding staff switch it on; switching it on for an event that
 * AiSensy carries moves that WhatsApp message to OpenWA — the AiSensy leg is
 * skipped, so nobody gets the same news twice.
 */

const SINGLETON = 'onboarding_channels';

/**
 * The message an OpenWA event starts with until staff write their own. It is
 * configuration, edited in Onboarding › Settings › APIs & Integrations; these
 * are only the first values a fresh database shows.
 */
const STARTER_TEXT: Record<OnboardingEvent, string> = {
  'onboarding.application.created': 'Hi {{name}}, we received your {{kind}} onboarding application ({{request_no}}).',
  'onboarding.email.verification': '',
  'onboarding.meeting.booked': 'Hi {{name}}, your {{kind}} onboarding call is booked for {{date}} at {{time}}. Reference: {{request_no}}.',
  'onboarding.meeting.scheduled': 'Hi {{name}}, your {{kind}} onboarding call is confirmed for {{date}} at {{time}}. Join here: {{link}}',
  'onboarding.meeting.rescheduled': 'Hi {{name}}, your {{kind}} onboarding call moved to {{date}} at {{time}}. Reference: {{request_no}}.',
  'onboarding.meeting.cancelled': 'Hi {{name}}, your {{kind}} onboarding call ({{request_no}}) was cancelled. {{reason}}',
  'onboarding.meeting.reminder': 'Reminder: your Duncit onboarding call is on {{date}} at {{time}}. Join here: {{link}}',
  'onboarding.meeting.completed': 'Hi {{name}}, thanks for your {{kind}} onboarding call. Our team will update you soon.',
  'onboarding.application.approved': 'Hi {{name}}, your {{kind}} interview is cleared. Our team is reviewing your application now.',
  'onboarding.application.rejected': 'Hi {{name}}, there is an update on your {{kind}} onboarding request: {{reason}}',
};

export interface ChannelView {
  event: OnboardingEvent;
  email: boolean;
  openwa: boolean;
  openwa_available: boolean;
  openwa_text: string;
  replaces_aisensy: boolean;
}

export interface ChannelSettingsView {
  openwa_account: string;
  events: ChannelView[];
  updated_at: string | null;
}

function rowFor(event: OnboardingEvent, saved: EventChannelRow | undefined): ChannelView {
  const available = OPENWA_EVENTS.includes(event);
  return {
    event,
    email: EMAIL_EVENTS.has(event),
    openwa: available && saved?.openwa === true,
    openwa_available: available,
    openwa_text: saved?.openwa_text?.trim() ? saved.openwa_text : STARTER_TEXT[event],
    replaces_aisensy: AISENSY_REPLACED.has(event),
  };
}

/** The mapping for every event, saved values over the starter ones. Read fresh each time, so a change applies at once. */
export async function channelSettings(): Promise<ChannelSettingsView> {
  const doc = await OnboardingChannelSettingsModel.findOne({ key: SINGLETON }).lean();
  const saved = new Map((doc?.events ?? []).map((row) => [row.event, row]));
  return {
    openwa_account: doc?.openwa_account ?? '',
    events: ONBOARDING_EVENTS.map((event) => rowFor(event, saved.get(event))),
    updated_at: doc?.updated_at ? new Date(doc.updated_at).toISOString() : null,
  };
}

export interface ChannelSettingsInput {
  openwa_account?: string | null;
  events?: Array<{ event: string; openwa: boolean; openwa_text?: string | null }> | null;
}

const TEXT_LIMIT = 2_000;

export async function saveChannelSettings(input: ChannelSettingsInput, by: string | null): Promise<ChannelSettingsView> {
  const current = await channelSettings();
  const incoming = new Map((input.events ?? []).map((row) => [row.event, row]));
  for (const event of incoming.keys()) {
    if (!isOnboardingEvent(event)) throw new Error(`Unknown event: ${event}`);
  }
  const events = current.events.map((row) => {
    const next = incoming.get(row.event);
    const openwa = next ? next.openwa && row.openwa_available : row.openwa;
    const text = (next?.openwa_text ?? row.openwa_text).trim();
    if (text.length > TEXT_LIMIT) throw new Error(`The ${row.event} message is longer than ${TEXT_LIMIT} characters`);
    if (openwa && !text) throw new Error(`Write the WhatsApp message for ${row.event} before switching OpenWA on`);
    return { event: row.event, openwa, openwa_text: text };
  });
  const account = (input.openwa_account ?? current.openwa_account).trim();
  if (events.some((row) => row.openwa) && !account) throw new Error('Pick the OpenWA number onboarding messages go out from');
  await OnboardingChannelSettingsModel.updateOne(
    { key: SINGLETON },
    { $set: { openwa_account: account, events, updated_by: by && Types.ObjectId.isValid(by) ? new Types.ObjectId(by) : null } },
    { upsert: true }
  );
  return channelSettings();
}

/** Whether OpenWA carries this event now — the meeting service skips AiSensy when it does. */
export async function openWaCarries(event: OnboardingEvent): Promise<boolean> {
  const settings = await channelSettings();
  return settings.events.some((row) => row.event === event && row.openwa);
}

/** `{{name}}` style placeholders filled; an unknown one is left blank, never shown raw. Pure. */
export function fillText(template: string, vars: Record<string, string>): string {
  return template.replaceAll(/\{\{\s*(\w+)\s*\}\}/g, (_match, key: string) => vars[key] ?? '').replaceAll(/[ \t]{2,}/g, ' ').trim();
}
