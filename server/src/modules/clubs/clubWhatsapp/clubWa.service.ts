import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import type { AuthUser } from '@context';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { connectedAccounts } from '@modules/crm/whatsapp/whatsapp.accounts';
import { WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { WaCommunicationModel, type IWaCommunication } from '@modules/platform/whatsapp/waCommunication.model';
import { renderAnnouncement, renderWelcome } from './clubWa.announce';
import { MINUTE_MS } from './clubWa.constants';
import { loadPodAnnouncement, toPerson } from './clubWa.data';
import { ClubWaDestinationStateModel, ClubWaEventModel, ClubWaGlobalModel, ClubWaSettingsModel, type IClubWaSettings } from './clubWa.model';
import { accountProblem, postToGroup } from './clubWa.send';
import { hashOf } from './clubWa.subjects';

/** What a person does by hand: look, preview, test, announce now, read the log, retry, stop everything. */

const badInput = (message: string, field: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

export const COMMUNICATION_TABLE: TableEntityConfig = {
  searchFields: ['destination_name', 'destination', 'text', 'trigger', 'error'],
  sortFields: { created_at: 'created_at', status: 'status', trigger: 'trigger' },
  filterFields: { status: { type: 'enum' }, provider: { type: 'enum' }, source: { type: 'enum' }, recipient_kind: { type: 'enum' }, trigger: { type: 'string' }, created_at: { type: 'date' } },
  defaultSort: { created_at: -1 },
};

export const toCommunicationPub = (row: IWaCommunication) => ({
  id: String(row._id),
  provider: row.provider,
  account_phone: row.account_phone,
  recipient_kind: row.recipient_kind,
  destination: row.destination,
  destination_name: row.destination_name,
  club_id: row.club_id ? String(row.club_id) : null,
  pod_id: row.pod_id ? String(row.pod_id) : null,
  user_id: row.user_id ? String(row.user_id) : null,
  text: row.text,
  media_url: row.media_url,
  template_name: row.template_name,
  campaign_name: row.campaign_name,
  source: row.source,
  trigger: row.trigger,
  initiated_by_name: row.initiated_by_name,
  provider_message_id: row.provider_message_id,
  status: row.status,
  error: row.error,
  retries: Math.max(0, (row.attempts?.length ?? 1) - 2),
  event_count: row.event_count,
  estimated_cost: row.estimated_cost,
  actual_cost: row.actual_cost,
  sent_at: row.sent_at ? row.sent_at.toISOString() : null,
  created_at: row.created_at.toISOString(),
});

async function settingsOf(clubId: Types.ObjectId): Promise<IClubWaSettings> {
  const settings = await ClubWaSettingsModel.findOne({ club_id: clubId });
  if (!settings) throw badInput('Set up WhatsApp for this club first.', 'club_id');
  return settings;
}

function destinationOf(settings: IClubWaSettings, destinationId?: string | null) {
  const destination = destinationId ? settings.destinations.find((entry) => String(entry._id) === destinationId) : settings.destinations.find((entry) => entry.primary);
  if (!destination) throw badInput('Pick one of this club’s WhatsApp groups.', 'destination_id');
  return destination;
}

/** The next pod of the club, for a preview when none is named. */
async function samplePodId(clubId: Types.ObjectId): Promise<Types.ObjectId | null> {
  const pod = await PodModel.findOne({ club_id: clubId, pod_date_time: { $gte: new Date() }, is_hidden: { $ne: true } }).sort({ pod_date_time: 1 }).select('_id').lean<{ _id: Types.ObjectId }>();
  return pod?._id ?? null;
}

async function podOfClub(clubId: Types.ObjectId, podId: string): Promise<Types.ObjectId> {
  if (!Types.ObjectId.isValid(podId) || !(await PodModel.exists({ _id: podId, club_id: clubId }))) throw badInput('Pick a pod of this club.', 'pod_id');
  return new Types.ObjectId(podId);
}

export const clubWaService = {
  /** Groups each connected account can post in, to pick from. `onlyFor` keeps a club admin to their club's own groups. */
  async groupChoices(onlyFor: Types.ObjectId | null = null) {
    const allowed = onlyFor ? new Set(((await ClubWaSettingsModel.findOne({ club_id: onlyFor }).select('destinations').lean())?.destinations ?? []).map((entry) => `${entry.account_key}|${entry.group_jid}`)) : null;
    // One choice per number: an engine companion of a number (whatsapp.accounts.ts) adds no groups of its own.
    const accounts = (await connectedAccounts()).flatMap((account) => (account.phone ? [{ key: account.key, phone: account.phone }] : []));
    const rows = await Promise.all(
      accounts.map(async (account) => {
        const groups = await WaGroupModel.find({ 'accounts.phone': account.phone }).select('group_jid name community_jid community_name is_announce accounts members_count').sort({ name: 1 }).limit(1000).lean();
        return groups.map((group) => {
          const isAdmin = group.accounts?.some((entry) => entry.phone === account.phone && entry.is_admin) ?? false;
          return {
            account_key: account.key,
            account_phone: account.phone,
            group_jid: group.group_jid,
            name: group.name ?? '',
            community_jid: group.community_jid ?? '',
            community_name: group.community_name ?? '',
            members_count: group.members_count ?? 0,
            is_admin: isAdmin,
            can_post: !group.is_announce || isAdmin,
          };
        });
      })
    );
    return rows.flat().filter((choice) => !allowed || allowed.has(`${choice.account_key}|${choice.group_jid}`));
  },

  async preview(clubId: Types.ObjectId, podId?: string | null) {
    const settings = await ClubWaSettingsModel.findOne({ club_id: clubId }).lean();
    const club = await ClubModel.findById(clubId).select('club_name').lean<{ club_name: string }>();
    const pod = podId ? await podOfClub(clubId, podId) : await samplePodId(clubId);
    const announcement = pod ? await loadPodAnnouncement(pod) : null;
    return {
      pod_id: pod ? String(pod) : null,
      announcement: announcement ? renderAnnouncement(announcement.data, settings?.announcement_template ?? '') : null,
      banner_url: announcement?.banner_url ?? '',
      welcome: renderWelcome(club?.club_name ?? '', [toPerson({ _id: new Types.ObjectId(), profile: { first_name: 'Asha', last_name: 'Verma' } })], settings?.welcome_template ?? ''),
    };
  },

  /** A test into one group, marked as a test. Batching and the interval do not apply; the log records it. */
  async sendTest(clubId: Types.ObjectId, destinationId: string | null | undefined, actor: AuthUser, actorName: string) {
    const settings = await settingsOf(clubId);
    const destination = destinationOf(settings, destinationId);
    const problem = await accountProblem(destination.account_key);
    if (problem) throw badInput('That WhatsApp account is not connected. Reconnect it in CRM › WhatsApp.', 'destination_id');
    const preview = await clubWaService.preview(clubId);
    const text = `[Test] ${preview.announcement ?? preview.welcome}`;
    const result = await postToGroup({ destination, text, image_url: '', club_id: clubId, pod_id: preview.pod_id, trigger: 'TEST', source: 'MANUAL', initiated_by_id: actor.id, initiated_by_name: actorName, event_count: 0 });
    const row = await WaCommunicationModel.findById(result.communication_id);
    return row ? toCommunicationPub(row) : null;
  },

  /** A pod's announcement now, by hand. The same text twice in a row is refused, so a double click posts once. */
  async announcePod(clubId: Types.ObjectId, podId: string, destinationId: string | null | undefined, actor: AuthUser, actorName: string) {
    const settings = await settingsOf(clubId);
    const destination = destinationOf(settings, destinationId);
    const pod = await podOfClub(clubId, podId);
    const announcement = await loadPodAnnouncement(pod);
    if (!announcement) throw badInput('This pod is cancelled or hidden, so it cannot be announced.', 'pod_id');
    if (await accountProblem(destination.account_key)) throw badInput('That WhatsApp account is not connected. Reconnect it in CRM › WhatsApp.', 'destination_id');
    const text = renderAnnouncement(announcement.data, settings.announcement_template);
    const hash = hashOf(`${text}\n${announcement.banner_url}`);
    const subject = `pod:${String(pod)}`;
    const state = await ClubWaDestinationStateModel.findOne({ club_id: clubId, destination_id: destination._id }).lean();
    if (state?.last_hashes && new Map(Object.entries(state.last_hashes)).get(subject) === hash) throw badInput('This group already has this exact announcement.', 'pod_id');
    const result = await postToGroup({ destination, text, image_url: announcement.banner_url, club_id: clubId, pod_id: pod, trigger: 'POD_ANNOUNCEMENT', source: 'MANUAL', initiated_by_id: actor.id, initiated_by_name: actorName, event_count: 0 });
    if (result.ok) {
      await ClubWaDestinationStateModel.updateOne({ club_id: clubId, destination_id: destination._id }, { $set: { last_sent_at: new Date(), [`last_hashes.${subject}`]: hash } }, { upsert: true });
    }
    const row = await WaCommunicationModel.findById(result.communication_id);
    return row ? toCommunicationPub(row) : null;
  },

  async communications(clubId: Types.ObjectId, query: TableQueryInput | null | undefined) {
    const { docs, total, page, page_size } = await runTableQuery<IWaCommunication>(WaCommunicationModel, { club_id: clubId }, query, COMMUNICATION_TABLE);
    return { rows: docs.map(toCommunicationPub), total, page, page_size };
  },

  /** What is waiting, what was held back as a repeat, and when each group may speak next. */
  async automationStatus(clubId: Types.ObjectId) {
    const settings = await ClubWaSettingsModel.findOne({ club_id: clubId }).lean();
    const [pending, suppressed, failed, states, global] = await Promise.all([
      ClubWaEventModel.countDocuments({ club_id: clubId, status: 'PENDING' }),
      ClubWaEventModel.countDocuments({ club_id: clubId, status: 'SUPPRESSED' }),
      ClubWaEventModel.find({ club_id: clubId, status: 'FAILED' }).sort({ created_at: -1 }).limit(50).lean(),
      ClubWaDestinationStateModel.find({ club_id: clubId }).lean(),
      ClubWaGlobalModel.findOne({ key: 'GLOBAL' }).lean(),
    ]);
    const destinations = await Promise.all(
      (settings?.destinations ?? []).map(async (destination) => {
        const state = states.find((entry) => entry.destination_id.equals(destination._id));
        const next = state?.last_sent_at ? new Date(state.last_sent_at.getTime() + destination.min_interval_minutes * MINUTE_MS) : null;
        return {
          destination_id: String(destination._id),
          group_name: destination.group_name,
          account_problem: await accountProblem(destination.account_key),
          last_sent_at: state?.last_sent_at?.toISOString() ?? null,
          next_eligible_at: next && next > new Date() ? next.toISOString() : null,
          last_error: state?.last_error ?? '',
        };
      })
    );
    return {
      global_paused: global?.paused ?? false,
      pending,
      suppressed,
      failed: failed.map((event) => ({ id: String(event._id), trigger: event.trigger, reason: event.reason, created_at: event.created_at.toISOString() })),
      destinations,
    };
  },

  /** A failed event goes back in line; it will be sent with the next window, with its latest list. */
  async retryEvent(clubId: Types.ObjectId, eventId: string) {
    if (!Types.ObjectId.isValid(eventId)) throw badInput('Pick a failed event.', 'event_id');
    const updated = await ClubWaEventModel.findOneAndUpdate({ _id: eventId, club_id: clubId, status: 'FAILED' }, { $set: { status: 'PENDING', attempts: 0, reason: '', processed_at: null } }, { new: true });
    if (!updated) throw badInput('Only a failed event of this club can be retried.', 'event_id');
    return true;
  },

  async globalStop() {
    const row = await ClubWaGlobalModel.findOne({ key: 'GLOBAL' }).lean();
    return { paused: row?.paused ?? false, reason: row?.reason ?? '', updated_at: row?.updated_at?.toISOString() ?? null };
  },

  async setGlobalStop(paused: boolean, reason: string, actor: AuthUser) {
    await ClubWaGlobalModel.updateOne({ key: 'GLOBAL' }, { $set: { paused, reason: reason.trim().slice(0, 300), updated_by_id: actor.id } }, { upsert: true });
    return clubWaService.globalStop();
  },
};
