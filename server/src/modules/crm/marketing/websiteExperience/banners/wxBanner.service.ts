import { randomInt } from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { badInput, notFound } from '../shared/wx.errors';
import { dayOf, dayRange, figuresBy, NO_FIGURES, type FigureRow } from '../shared/wx.figures';
import { linkProblem } from '../shared/wx.links';
import { forgetLive } from '../shared/wx.live';
import { WxBannerModel, type WxBannerDoc } from './wxBanner.model';
import { BANNER_LIMITS, TRACK_PREFIX, type BannerKind } from './wxBanner.types';
import type { BannerInput } from './wxBanner.validator';

/** What the console lists: a banner and what the websites counted for it. */
export type BannerRow = WxBannerDoc & { id: string; figures: BannerFigures };

export interface BannerFigures {
  impressions: number;
  /** A press anywhere on it. */
  clicks: number;
  /** A press on its own link. */
  link_clicks: number;
  /** A press on its terms link. */
  terms_clicks: number;
  dismissals: number;
  /** Clicks per hundred impressions, one decimal. */
  ctr: number;
}

const DAY_MS = 86_400_000;
const TRACK_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TRACK_LENGTH = 6;
const TRACK_ATTEMPTS = 5;

export const newTrackId = (kind: BannerKind): string =>
  `${TRACK_PREFIX[kind]}-${Array.from({ length: TRACK_LENGTH }, () => TRACK_ALPHABET[randomInt(TRACK_ALPHABET.length)]).join('')}`;

/** An id that cannot be a banner's is answered like one that is gone. */
function known(id: string): string {
  if (!isValidObjectId(id)) throw notFound('banner');
  return id;
}

const figuresOf = (row: FigureRow = NO_FIGURES): BannerFigures => ({
  impressions: row.impressions,
  clicks: row.clicks,
  link_clicks: row.cta_clicks,
  terms_clicks: row.interactions,
  dismissals: row.dismissals,
  ctr: row.impressions > 0 ? Math.round((row.clicks / row.impressions) * 1000) / 10 : 0,
});

/** Refuses a link the website-experience rules would not open, naming the field. */
async function checkLinks(input: BannerInput): Promise<void> {
  for (const field of ['link_url', 'terms_url'] as const) {
    const problem = input[field] ? await linkProblem(input[field]) : null;
    if (problem) throw badInput(field, problem);
  }
}

/** Every write is seen by the websites within seconds: this process at once, the others within the cache's life. */
function changed<T>(result: T): T {
  forgetLive();
  return result;
}

async function insert(input: BannerInput, actor: string, attempt = 1): Promise<WxBannerDoc> {
  try {
    const created = await WxBannerModel.create({ ...input, track_id: newTrackId(input.kind), created_by: actor, updated_by: actor });
    return created.toObject();
  } catch (error) {
    // Two tracking ids met: a new one is drawn.
    if (isDuplicateKeyError(error) && attempt < TRACK_ATTEMPTS) return insert(input, actor, attempt + 1);
    throw error;
  }
}

export const wxBannerService = {
  /** One kind's banners, highest priority first, with what the websites counted over the last `days` days. */
  async list(kind: BannerKind, days: number): Promise<BannerRow[]> {
    const range = dayRange(dayOf(new Date(Date.now() - (days - 1) * DAY_MS)), null);
    const [banners, rows] = await Promise.all([
      WxBannerModel.find({ kind }).sort({ priority: -1, created_at: 1 }).lean<WxBannerDoc[]>(),
      figuresBy({ kind: 'BANNER', ...range }, 'entity_id'),
    ]);
    const byId = new Map(rows.map((row) => [row._id, row]));
    return banners.map((banner) => ({ ...banner, id: String(banner._id), figures: figuresOf(byId.get(String(banner._id))) }));
  },

  async create(input: BannerInput, actor: string): Promise<WxBannerDoc> {
    await checkLinks(input);
    return changed(await insert(input, actor));
  },

  /** The whole banner is sent; its kind and tracking id never change. */
  async update(id: string, input: BannerInput, actor: string): Promise<WxBannerDoc> {
    const current = await WxBannerModel.findById(known(id)).lean<WxBannerDoc>();
    if (!current) throw notFound('banner');
    if (current.kind !== input.kind) throw badInput('kind', 'A top strip stays a top strip and a page banner a page banner.');
    await checkLinks(input);
    const saved = await WxBannerModel.findByIdAndUpdate(known(id), { $set: { ...input, updated_by: actor } }, { new: true }).lean<WxBannerDoc>();
    if (!saved) throw notFound('banner');
    return changed(saved);
  },

  async setEnabled(id: string, enabled: boolean, actor: string): Promise<WxBannerDoc> {
    const saved = await WxBannerModel.findByIdAndUpdate(known(id), { $set: { enabled, updated_by: actor } }, { new: true }).lean<WxBannerDoc>();
    if (!saved) throw notFound('banner');
    return changed(saved);
  },

  /** Higher shows first. Checked against the same limits as the form. */
  async setPriority(id: string, priority: number, actor: string): Promise<WxBannerDoc> {
    if (!Number.isInteger(priority) || priority < 0 || priority > BANNER_LIMITS.priority) throw badInput('priority', `A whole number from 0 to ${BANNER_LIMITS.priority}.`);
    const saved = await WxBannerModel.findByIdAndUpdate(known(id), { $set: { priority, updated_by: actor } }, { new: true }).lean<WxBannerDoc>();
    if (!saved) throw notFound('banner');
    return changed(saved);
  },

  /** Takes it off the websites for good. Its figures stay in the website-experience counters. */
  async remove(id: string): Promise<boolean> {
    const removed = await WxBannerModel.findByIdAndDelete(known(id)).lean<WxBannerDoc>();
    if (!removed) throw notFound('banner');
    return changed(true);
  },
};
