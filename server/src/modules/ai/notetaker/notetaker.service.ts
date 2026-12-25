/**
 * What a person can do with the Notetaker from a console: schedule the bot,
 * send it now, stop or cancel it, retry, edit and review the notes, save
 * reviewed CRM notes to the lead, export and delete. Every call checks the
 * console role and the meeting's owner first (notetaker.access); nothing is
 * written to the CRM until a person reviewed the notes and asked for it.
 */
import { GraphQLError } from 'graphql';
import { Types, isObjectIdOrHexString } from 'mongoose';
import { z } from 'zod';
import type { AuthUser } from '@context';
import { hasRole } from '@middleware/rbac';
import { validate } from '@utils/validate';
import { CRM_RW, CRM_LEAD_ENTITY_TYPES, type CrmLeadEntityType } from '@modules/crm/crm/crm.constants';
import { LEAD_MODELS, LEAD_NAME_FIELDS } from '@modules/crm/crm/leadModels';
import { manualLogService } from '@modules/crm/manualLog/manualLog.service';
import { MeetingModel } from '@modules/survey/meeting.model';
import { LANGUAGES, LIVE_STATUSES, MEET_URL, NOTETAKER_SOURCES, type NotetakerSource } from './notetaker.constants';
import { NotetakerMeetingModel, type LeanNotetakerMeeting, type NotetakerMeetingFields } from './notetaker.model';
import { notetakerSettingsService } from './notetakerSettings.service';
import { workerUnavailableReason } from './notetaker.worker.client';
import { assertAnySource, assertSource, readableMeeting, writableMeeting } from './notetaker.access';
import { event, updateWithEvent } from './notetaker.events';
import { makeNotes, purgeMeeting } from './notetaker.finish';
import { notesReply } from './notetaker.notes';
import { planSafely } from './notetaker.delivery.plan';
import { shareOutcome } from './notetaker.duplicates';
import { ownerName } from './notetaker.calendar';
import { notesHtml, notesDocument } from './notetaker.view';

const badInput = (message: string, field?: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', ...(field ? { field } : {}) } });

export const scheduleInput = z
  .object({
    source: z.enum(NOTETAKER_SOURCES),
    title: z.string().trim().min(1, 'Give the meeting a title.').max(200),
    meeting_url: z.string().trim().regex(MEET_URL, 'Paste a Google Meet link, like https://meet.google.com/abc-defg-hij.'),
    scheduled_at: z.iso.datetime({ offset: true }).nullish(),
    auto_join: z.boolean().nullish(),
    language: z.enum(LANGUAGES).nullish(),
    link_kind: z.enum(['CRM_LEAD', 'ONBOARDING_MEETING']).nullish(),
    link_entity_type: z.string().nullish(),
    link_entity_id: z.string().nullish(),
    consent_confirmed: z.literal(true, { error: 'Confirm that everyone in the meeting is told it is recorded.' }),
  })
  .refine((v) => !v.link_kind || isObjectIdOrHexString(v.link_entity_id ?? ''), { message: 'Pick the record this meeting is about.', path: ['link_entity_id'] })
  .refine((v) => v.link_kind !== 'CRM_LEAD' || (CRM_LEAD_ENTITY_TYPES as readonly string[]).includes(v.link_entity_type ?? ''), {
    message: 'Pick the kind of lead.',
    path: ['link_entity_type'],
  })
  .refine((v) => !v.link_kind || (v.link_kind === 'CRM_LEAD' ? v.source === 'CRM' : v.source === 'ONBOARDING'), {
    message: 'This console cannot link a meeting to that kind of record.',
    path: ['link_kind'],
  });

const notesInput = notesReply.extend({
  action_items: z.array(z.object({ text: z.string().trim().min(1).max(600), owner: z.string().trim().max(120), due: z.string().trim().max(120), done: z.boolean() })).max(60),
});

type ScheduleInput = z.infer<typeof scheduleInput>;

/** The record a meeting is linked to, with its name; the record must exist. */
async function resolveLink(input: ScheduleInput): Promise<NotetakerMeetingFields['link']> {
  if (!input.link_kind || !input.link_entity_id) return null;
  if (input.link_kind === 'CRM_LEAD') {
    const type = input.link_entity_type as CrmLeadEntityType;
    const field = LEAD_NAME_FIELDS[type];
    const lead = await LEAD_MODELS[type].collection.findOne({ _id: new Types.ObjectId(input.link_entity_id) }, { projection: { [field]: 1 } });
    if (!lead) throw badInput('That lead does not exist any more.', 'link_entity_id');
    return { kind: 'CRM_LEAD', entity_type: type, entity_id: input.link_entity_id, label: String(lead[field] ?? '') };
  }
  const meeting = await MeetingModel.findById(input.link_entity_id).select('request_no kind contact_name guest').lean();
  if (!meeting) throw badInput('That onboarding meeting does not exist any more.', 'link_entity_id');
  const who = meeting.contact_name || meeting.guest?.name || '';
  return { kind: 'ONBOARDING_MEETING', entity_type: '', entity_id: input.link_entity_id, label: [meeting.request_no || meeting.kind, who].filter(Boolean).join(' · ') };
}

const reload = (id: Types.ObjectId | string): Promise<LeanNotetakerMeeting> => NotetakerMeetingModel.findById(id).orFail().lean<LeanNotetakerMeeting>().exec();

/** Change a meeting only while it is still in one of `from`: a meeting that moved on meanwhile is reported, not overwritten. */
async function move(meeting: LeanNotetakerMeeting, from: readonly string[], set: Record<string, unknown>, action: string, by: string, note = ''): Promise<LeanNotetakerMeeting> {
  const res = await NotetakerMeetingModel.updateOne({ _id: meeting._id, status: { $in: from } }, { $set: set, $push: { events: event(action, by, note) } });
  if (!res.modifiedCount) throw badInput('This meeting has moved on meanwhile. Refresh and try again.');
  return reload(meeting._id);
}

/** No meeting is taken while there is no worker to send: it would only wait in the queue and fail. */
async function assertWorkerReady(): Promise<void> {
  const reason = await workerUnavailableReason();
  if (reason) throw badInput(reason);
}

async function crmSave(user: AuthUser, meeting: LeanNotetakerMeeting, by: string): Promise<void> {
  if (meeting.source !== 'CRM' || meeting.link?.kind !== 'CRM_LEAD') throw badInput('Only a CRM meeting linked to a lead can be saved to the CRM.');
  if (!hasRole(user, CRM_RW)) throw new GraphQLError('Access Denied', { extensions: { code: 'FORBIDDEN' } });
  if (meeting.crm_activity_id) throw badInput('These notes are already in the lead’s activity log.');
  const notes = meeting.notes as NonNullable<LeanNotetakerMeeting['notes']>;
  // Claim the save first, so a double click cannot write the notes twice.
  const claim = await NotetakerMeetingModel.updateOne({ _id: meeting._id, crm_activity_id: '' }, { $set: { crm_activity_id: 'SAVING' } });
  if (!claim.modifiedCount) throw badInput('These notes are already being saved to the CRM.');
  try {
    const activity = await manualLogService.create(
      {
        entity_type: meeting.link.entity_type as CrmLeadEntityType,
        entity_id: meeting.link.entity_id,
        summary: `Meeting notes: ${meeting.title}`,
        body_html: notesHtml(meeting, notes),
        body_text: notesDocument(notes, false),
      },
      { id: user.id, roles: user.roles }
    );
    await updateWithEvent(meeting._id, { crm_activity_id: activity.id }, event('SAVED_TO_CRM', by));
  } catch (error) {
    await NotetakerMeetingModel.updateOne({ _id: meeting._id }, { $set: { crm_activity_id: '' } });
    throw error;
  }
}

export const notetakerService = {
  async schedule(user: AuthUser, raw: unknown): Promise<LeanNotetakerMeeting> {
    // Someone who uses no console's notetaker is refused before their input is even read.
    assertAnySource(user);
    const input = await validate(scheduleInput, raw);
    assertSource(user, input.source);
    const { settings, row, on } = await notetakerSettingsService.source(input.source);
    if (!on) throw badInput('The Notetaker is switched off for this console. Ask Tech to switch it on.');
    await assertWorkerReady();
    const waiting = await NotetakerMeetingModel.countDocuments({ status: { $in: ['SCHEDULED', 'QUEUED'] } });
    if (waiting >= settings.max_queue) throw badInput(`${waiting} meetings are already waiting for the bot. Try again later.`);
    const at = input.scheduled_at ? new Date(input.scheduled_at) : null;
    const later = at !== null && at.getTime() > Date.now();
    const by = await ownerName(new Types.ObjectId(user.id));
    const created = await NotetakerMeetingModel.create({
      source: input.source as NotetakerSource,
      title: input.title,
      meeting_url: input.meeting_url,
      bot_name: row.bot_name,
      status: later ? 'SCHEDULED' : 'QUEUED',
      auto_join: input.auto_join ?? true,
      scheduled_at: at ?? new Date(),
      language: input.language ?? (row.language || settings.default_language),
      link: await resolveLink(input),
      owner_id: new Types.ObjectId(user.id),
      owner_name: by,
      consent_confirmed_by: by || user.id,
      consent_confirmed_at: new Date(),
      events: [event('SCHEDULED', by), event('CONSENT', by, 'Confirmed everyone in the meeting is told it is recorded.')],
    });
    return reload(created._id);
  },

  async joinNow(user: AuthUser, id: string) {
    const meeting = await writableMeeting(user, id);
    if (!(await notetakerSettingsService.source(meeting.source)).on) throw badInput('The Notetaker is switched off for this console.');
    await assertWorkerReady();
    return move(meeting, ['SCHEDULED'], { status: 'QUEUED', scheduled_at: new Date() }, 'QUEUED', await ownerName(new Types.ObjectId(user.id)), 'Join now.');
  },

  async stop(user: AuthUser, id: string) {
    const meeting = await writableMeeting(user, id);
    // Following another meeting's bot: stopping leaves that call to its owner, and this meeting out of it.
    const set = meeting.shared_from ? { status: 'CANCELLED', shared_from: null } : { stop_requested: true };
    return move(meeting, LIVE_STATUSES, set, 'STOPPED', await ownerName(new Types.ObjectId(user.id)));
  },

  async cancel(user: AuthUser, id: string) {
    const meeting = await writableMeeting(user, id);
    const cancelled = await move(meeting, ['SCHEDULED', 'QUEUED'], { status: 'CANCELLED', shared_from: null }, 'CANCELLED', await ownerName(new Types.ObjectId(user.id)));
    await shareOutcome(meeting._id);
    return cancelled;
  },

  /** A failed join joins again; failed notes are made again. */
  async retry(user: AuthUser, id: string) {
    const meeting = await writableMeeting(user, id);
    const by = await ownerName(new Types.ObjectId(user.id));
    if (meeting.status === 'FAILED' && !meeting.segments.length) {
      const again = { status: 'QUEUED', scheduled_at: new Date(), failure_code: '', failure_reason: '', stop_requested: false, shared_from: null, failure_alerted_at: null };
      return move(meeting, ['FAILED'], again, 'RETRIED', by);
    }
    if (meeting.status === 'COMPLETED' && meeting.notes_status === 'FAILED') {
      await makeNotes(meeting, by);
      return reload(meeting._id);
    }
    throw badInput('Only a meeting the bot could not join, or whose notes failed, can be tried again.');
  },

  async regenerate(user: AuthUser, id: string) {
    const meeting = await writableMeeting(user, id);
    if (meeting.status !== 'COMPLETED') throw badInput('Notes are made once the meeting is over and transcribed.');
    await makeNotes(meeting, await ownerName(new Types.ObjectId(user.id)));
    return reload(meeting._id);
  },

  async updateNotes(user: AuthUser, id: string, raw: unknown) {
    const meeting = await writableMeeting(user, id);
    if (meeting.status !== 'COMPLETED') throw badInput('Notes can be edited once the meeting is over.');
    const notes = await validate(notesInput, raw);
    await updateWithEvent(meeting._id, { notes, notes_status: 'READY', notes_error: '' }, event('NOTES_EDITED', await ownerName(new Types.ObjectId(user.id))));
    await shareOutcome(meeting._id);
    return reload(meeting._id);
  },

  /** Mark the notes reviewed; with save_to_crm, add them to the linked lead's activity log (once). */
  async review(user: AuthUser, id: string, saveToCrm: boolean) {
    const meeting = await writableMeeting(user, id);
    if (meeting.notes_status !== 'READY' || !meeting.notes) throw badInput('There are no notes to review yet.');
    const by = await ownerName(new Types.ObjectId(user.id));
    if (saveToCrm) await crmSave(user, meeting, by);
    await updateWithEvent(meeting._id, { reviewed_by: by, reviewed_at: new Date() }, event('REVIEWED', by));
    await planSafely(meeting, 'AFTER_REVIEW');
    return reload(meeting._id);
  },

  async remove(user: AuthUser, id: string): Promise<boolean> {
    const meeting = await writableMeeting(user, id);
    if (LIVE_STATUSES.includes(meeting.status)) throw badInput('Stop the bot before deleting this meeting.');
    await purgeMeeting(meeting);
    await shareOutcome(meeting._id);
    return true;
  },

  read: readableMeeting,
};
