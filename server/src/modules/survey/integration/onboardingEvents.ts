import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { isWhatsappDestination } from '@utils/phone';
import { maskEmail } from '@modules/crm/marketing/crmAudience/crmAudience.contact';
import { meetingKindLabel, meetingService, slotPartsTz } from '../meeting.service';
import type { OnboardingEvent, OnboardingSource } from './onboardingIntegration.constants';
import { OnboardingCallbackHookModel, OnboardingDeliveryModel, type DeliveryChannel } from './onboardingIntegration.model';
import { channelSettings, fillText } from './onboardingChannels';
import { runDelivery } from './onboardingDelivery';
import { logIntegration, newCorrelationId } from './onboardingLog';

/**
 * The one place an onboarding event fans out from. The meeting service calls
 * `emitMeetingEvent` beside the email it already sends; this files the
 * Integration Logs row, queues a signed callback for every hook following the
 * event, and queues the OpenWA message when staff switched OpenWA on for it.
 *
 * Never throws and never blocks the action: the meeting is already saved, and a
 * partner endpoint being down must not fail a booking.
 */

/** What an event needs to know about a meeting row (a lean doc or a document). */
export interface MeetingLike {
  _id: unknown;
  request_no?: string | null;
  kind: string;
  status?: string | null;
  source?: string | null;
  user_id?: unknown;
  requested_at?: Date | null;
  scheduled_at?: Date | null;
  meeting_link?: string | null;
  approval_status?: string | null;
  contact_name?: string | null;
  contact_phone?: string | null;
  guest?: { name?: string | null; phone_extension?: string | null; phone_number?: string | null } | null;
}

export interface EmitOptions {
  reason?: string | null;
  source?: OnboardingSource | null;
  correlation_id?: string;
}

const LEASE_MS = 2 * 60_000;

const digits = (value: string | null | undefined): string => (value ?? '').replaceAll(/\D/g, '');

/** The WhatsApp number an applicant gave, as digits with the country code. Pure. */
export function applicantPhone(doc: Pick<MeetingLike, 'contact_phone' | 'guest'>): string {
  const typed = digits(doc.contact_phone);
  if (typed) return typed;
  return digits(`${doc.guest?.phone_extension ?? ''}${doc.guest?.phone_number ?? ''}`);
}

const effectiveAt = (doc: MeetingLike): Date | null => doc.scheduled_at ?? doc.requested_at ?? null;

/** The callback body. It names the meeting, never the applicant's email or number. Pure. */
export function webhookPayload(event: OnboardingEvent, doc: MeetingLike, key: string, reason: string) {
  const at = effectiveAt(doc);
  return {
    id: key,
    event,
    occurred_at: new Date().toISOString(),
    data: {
      meeting_id: String(doc._id),
      request_no: doc.request_no ?? null,
      kind: doc.kind,
      status: doc.status ?? null,
      source: doc.source ?? null,
      approval_status: doc.approval_status ?? null,
      scheduled_at: at ? at.toISOString() : null,
      meeting_link: doc.meeting_link || null,
      reason: reason || null,
    },
  };
}

async function queue(channel: DeliveryChannel, event: OnboardingEvent, key: string, correlation: string, fields: Record<string, unknown>) {
  try {
    const row = await OnboardingDeliveryModel.create({
      channel,
      event,
      idempotency_key: key,
      correlation_id: correlation,
      next_attempt_at: new Date(Date.now() + LEASE_MS),
      ...fields,
    });
    await runDelivery(row.toObject());
  } catch (error) {
    // The unique key refused a second copy: this event was already queued for this target.
    if ((error as { code?: number }).code === 11000) return;
    logs.server.error('onboarding-integration', 'queue', { error, event, channel });
  }
}

async function openWaText(event: OnboardingEvent, doc: MeetingLike, template: string, reason: string): Promise<string> {
  const { timezone_offset_minutes: offset } = await meetingService.availability();
  const at = effectiveAt(doc);
  const when = slotPartsTz(at ? at.toISOString() : null, offset);
  return fillText(template, {
    name: doc.guest?.name || doc.contact_name || 'there',
    kind: meetingKindLabel(doc.kind),
    date: when.date,
    time: when.time,
    link: doc.meeting_link || '',
    request_no: doc.request_no ?? '',
    reason,
    event,
  });
}

async function fanOut(event: OnboardingEvent, doc: MeetingLike, opts: EmitOptions, correlation: string): Promise<void> {
  const meetingId = Types.ObjectId.isValid(String(doc._id)) ? new Types.ObjectId(String(doc._id)) : null;
  const slot = effectiveAt(doc)?.getTime() ?? 0;
  const base = `${event}:${String(doc._id)}:${slot}`;
  const reason = opts.reason?.trim() ?? '';
  const [hooks, settings] = await Promise.all([
    OnboardingCallbackHookModel.find({ enabled: true, events: event }).select('_id').lean(),
    channelSettings(),
  ]);
  const payloadKey = (target: string) => `${base}:${target}`;
  await Promise.all(
    hooks.map((hook) =>
      queue('WEBHOOK', event, payloadKey(String(hook._id)), correlation, {
        hook_id: hook._id,
        meeting_id: meetingId,
        payload: webhookPayload(event, doc, payloadKey(String(hook._id)), reason),
      })
    )
  );
  const row = settings.events.find((item) => item.event === event);
  const phone = applicantPhone(doc);
  if (!row?.openwa) return;
  if (!isWhatsappDestination(phone)) {
    await logIntegration({ kind: 'WHATSAPP_OUT', status: 'SKIPPED', integration: 'OPENWA', event_type: event, correlation_id: correlation, meeting_id: String(doc._id), request_no: doc.request_no ?? '', summary: 'The applicant gave no valid WhatsApp number' });
    return;
  }
  await queue('OPENWA', event, payloadKey('openwa'), correlation, {
    meeting_id: meetingId,
    payload: { account: settings.openwa_account, phone, text: await openWaText(event, doc, row.openwa_text, reason), request_no: doc.request_no ?? '' },
  });
}

/** Fan a meeting event out to callbacks and OpenWA, and log it. Never throws. */
export async function emitMeetingEvent(event: OnboardingEvent, doc: MeetingLike | null | undefined, opts: EmitOptions = {}): Promise<void> {
  if (!doc) return;
  const correlation = opts.correlation_id ?? newCorrelationId();
  try {
    await logIntegration({
      kind: 'MEETING',
      status: 'SUCCESS',
      source: (opts.source ?? doc.source ?? null) as OnboardingSource | null,
      integration: 'ONBOARDING_ENGINE',
      event_type: event,
      correlation_id: correlation,
      applicant_id: doc.user_id ? String(doc.user_id) : '',
      meeting_id: String(doc._id),
      request_no: doc.request_no ?? '',
      summary: `${event} (${doc.status ?? 'no status'})`,
    });
    await fanOut(event, doc, opts, correlation);
  } catch (error) {
    logs.server.error('onboarding-integration', 'emit', { error, event, meetingId: String(doc._id) });
  }
}

/** The verification code was sent. Hooks hear that it happened — never the code or the full address. */
export async function emitEmailVerification(email: string, source: OnboardingSource, correlation = newCorrelationId()): Promise<void> {
  const event: OnboardingEvent = 'onboarding.email.verification';
  try {
    await logIntegration({ kind: 'EMAIL', status: 'SUCCESS', source, integration: 'EMAIL', event_type: event, correlation_id: correlation, summary: `Verification code emailed to ${maskEmail(email)}` });
    const hooks = await OnboardingCallbackHookModel.find({ enabled: true, events: event }).select('_id').lean();
    await Promise.all(
      hooks.map((hook) => {
        const key = `${event}:${correlation}:${String(hook._id)}`;
        return queue('WEBHOOK', event, key, correlation, {
          hook_id: hook._id,
          payload: { id: key, event, occurred_at: new Date().toISOString(), data: { email: maskEmail(email), source } },
        });
      })
    );
  } catch (error) {
    logs.server.error('onboarding-integration', 'emitEmailVerification', { error });
  }
}
