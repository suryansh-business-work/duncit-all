import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import {
  AppPopupModel,
  AppPopupSeenModel,
  type AppPopupClientPlatform,
  type AppPopupDoc,
  type AppPopupPlatform,
} from './appPopup.model';
import { popupCtaProblem, popupImageProblem, type PopupProblem } from './appPopup.validator';
import { audienceListService } from '@modules/crm/marketing/audienceList.service';
import { isShownTo } from '@modules/crm/marketing/campaigns/app/app.gate';
import { notePopupClosed } from '@modules/crm/marketing/campaigns/app/app.tracking';
import type { Viewer } from '@modules/crm/marketing/campaigns/app/app.viewer';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';

const TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'cta_label'],
  sortFields: {
    name: 'name',
    enabled: 'enabled',
    platform: 'platform',
    audience_type: 'audience_type',
    start_at: 'start_at',
    end_at: 'end_at',
    close_button_enabled: 'close_button_enabled',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    name: { type: 'string' },
    enabled: { type: 'boolean' },
    platform: { type: 'enum' },
    audience_type: { type: 'enum' },
    start_at: { type: 'date' },
    end_at: { type: 'date' },
    close_button_enabled: { type: 'boolean' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export interface AppPopupInput {
  name: string;
  image_url: string;
  start_at: string;
  end_at: string;
  enabled?: boolean | null;
  platform?: AppPopupPlatform | null;
  close_button_enabled?: boolean | null;
  cta_label?: string | null;
  cta_url?: string | null;
  audience_type?: 'ALL_USERS' | 'AUDIENCE_LIST' | null;
  audience_list_id?: string | null;
}

const bad = (message: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

const notFound = () => new GraphQLError('Popup not found', { extensions: { code: 'NOT_FOUND' } });

function assertNone(problem: PopupProblem | null) {
  if (problem) throw bad(problem.message);
}

/** A campaign's popup is changed and ended with its campaign, so what it showed and what it did stay together. */
async function assertNotCampaign(id: string) {
  if (await AppPopupModel.exists({ _id: id, campaign_id: { $type: 'string' } })) {
    throw bad('This popup belongs to a campaign. End or delete it from Campaigns.');
  }
}

/** A usable ObjectId, or null — a malformed id is never persisted. */
const toObjectId = (raw?: string | null) =>
  raw && Types.ObjectId.isValid(raw) ? new Types.ObjectId(raw) : null;

/** An ISO timestamp as a Date, rejecting the unparseable rather than storing
 * an Invalid Date that would silently never match a window. */
function parseDate(raw: string, label: string): Date {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) throw bad(`${label} is not a valid date`);
  return date;
}

const toPub = (doc: any) => ({
  id: String(doc._id),
  name: doc.name,
  image_url: doc.image_url,
  start_at: doc.start_at.toISOString(),
  end_at: doc.end_at.toISOString(),
  enabled: doc.enabled,
  platform: doc.platform,
  close_button_enabled: doc.close_button_enabled,
  cta_label: doc.cta_label,
  cta_url: doc.cta_url,
  audience_type: doc.audience_type,
  audience_list_id: doc.audience_list_id ? String(doc.audience_list_id) : null,
  campaign_id: doc.campaign_id ?? null,
  created_at: doc.created_at.toISOString(),
  updated_at: doc.updated_at.toISOString(),
});

/**
 * The stored shape for a create or an update. Validation lives here so both
 * paths enforce the same contract — a popup that fails these rules can never
 * reach a phone, so the window and the audience are checked, not trusted.
 */
function toDoc(input: AppPopupInput) {
  if (!input.name.trim()) throw bad('Name is required');
  assertNone(popupImageProblem(input.image_url));

  const start = parseDate(input.start_at, 'Start date');
  const end = parseDate(input.end_at, 'End date');
  if (end <= start) throw bad('End date must be after the start date');

  const audienceType = input.audience_type ?? 'ALL_USERS';
  const listId = input.audience_list_id ?? '';
  if (audienceType === 'AUDIENCE_LIST' && !Types.ObjectId.isValid(listId)) {
    throw bad('Pick an audience list');
  }

  const ctaUrl = input.cta_url?.trim() ?? '';
  const ctaLabel = input.cta_label?.trim() ?? '';
  assertNone(popupCtaProblem({ cta_label: ctaLabel, cta_url: ctaUrl }));

  return {
    name: input.name.trim(),
    image_url: input.image_url.trim(),
    start_at: start,
    end_at: end,
    enabled: input.enabled ?? true,
    platform: input.platform ?? 'BOTH',
    close_button_enabled: input.close_button_enabled ?? true,
    cta_label: ctaLabel,
    cta_url: ctaUrl,
    audience_type: audienceType,
    // Switching back to ALL_USERS must drop the list, or a later switch to
    // AUDIENCE_LIST would silently reuse a segment nobody re-picked.
    audience_list_id: audienceType === 'AUDIENCE_LIST' ? new Types.ObjectId(listId) : null,
  };
}

/** Which stored targets a client is allowed to see. A desktop browser is
 * neither store build, so it only ever gets the popups aimed at everyone. */
function platformTargets(client: AppPopupClientPlatform): AppPopupPlatform[] {
  if (client === 'WEB') return ['BOTH'];
  return ['BOTH', client];
}

type Candidate = Pick<AppPopupDoc, 'campaign_id' | 'audience_type' | 'audience_list_id'>;

/** Whether a popup that is on now is this member's to see. */
async function isFor(doc: Candidate, viewer: Viewer): Promise<boolean> {
  if (doc.campaign_id) return await isShownTo(doc.campaign_id, viewer);
  if (doc.audience_type === 'ALL_USERS') return true;
  return await audienceListService.matchesUser(doc.audience_list_id?.toHexString() ?? '', viewer.user_id);
}

/** The first of them that is; the ones after it are not looked into. */
async function firstFor<T extends Candidate>([doc, ...rest]: readonly T[], viewer: Viewer): Promise<T | null> {
  if (!doc) return null;
  return (await isFor(doc, viewer)) ? doc : await firstFor(rest, viewer);
}

export const appPopupService = {
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<any>(
      AppPopupModel,
      {},
      input,
      TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async create(input: AppPopupInput, createdBy?: string | null) {
    const doc = await AppPopupModel.create({ ...toDoc(input), created_by: toObjectId(createdBy) });
    return toPub(doc);
  },

  async update(id: string, input: AppPopupInput) {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    await assertNotCampaign(id);
    const doc = await AppPopupModel.findByIdAndUpdate(id, toDoc(input), { new: true });
    if (!doc) throw notFound();
    return toPub(doc);
  },

  async remove(id: string) {
    if (!Types.ObjectId.isValid(id)) throw notFound();
    await assertNotCampaign(id);
    const deleted = await AppPopupModel.findByIdAndDelete(id);
    if (!deleted) throw notFound();
    return true;
  },

  /**
   * The one popup to show this user on app open, or null.
   *
   * Everything cheap is a query condition — the switch, the date window, the
   * platform, and the popups this user already closed. Only the audience-list
   * test needs a second read, so the candidates are walked newest-first and the
   * first match wins: two overlapping campaigns show one popup, not two.
   *
   * A popup an app campaign shows is the campaign's to give: `device` is where
   * this member is, as the server tells it.
   */
  async activeFor(userId: string, client: AppPopupClientPlatform, device: Viewer['device'] = null) {
    if (!Types.ObjectId.isValid(userId)) return null;
    const now = new Date();
    const seen = await AppPopupSeenModel.find({ user_id: new Types.ObjectId(userId) }).select(
      'popup_id'
    );

    const candidates = await AppPopupModel.find({
      enabled: true,
      start_at: { $lte: now },
      end_at: { $gte: now },
      platform: { $in: platformTargets(client) },
      _id: { $nin: seen.map((row: any) => row.popup_id) },
    }).sort({ created_at: -1 });

    const mine = await firstFor(candidates, { user_id: userId, device });
    return mine ? toPub(mine) : null;
  },

  /**
   * Remember that this user closed this popup. Idempotent by the unique index:
   * closing twice (or from two devices) writes the row once.
   */
  async markSeen(userId: string, popupId: string, device: Viewer['device'] = null) {
    if (!Types.ObjectId.isValid(popupId)) throw notFound();
    const row = { user_id: new Types.ObjectId(userId), popup_id: new Types.ObjectId(popupId) };
    await AppPopupSeenModel.updateOne(row, { $setOnInsert: row }, { upsert: true });
    const popup = await AppPopupModel.findById(row.popup_id).select('campaign_id').lean();
    if (popup?.campaign_id) await notePopupClosed(popup.campaign_id, { user_id: userId, device });
    return true;
  },
};
