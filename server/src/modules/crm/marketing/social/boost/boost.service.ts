import { GraphQLError } from 'graphql';
import { isValidObjectId, mongo } from 'mongoose';
import { logs } from '@observability/log';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { SocialApiError } from '../providers/http';
import { adsConfig, requireAdsConfig, type AdsConfig } from './boost.config';
import { badInput, parsedBoost, type BoostInput } from './boost.input';
import { adAccountCurrency, createPausedAd, pauseAd, readAd, searchCities, startAd, type MadeAd } from './boost.meta';
import { SocialBoostModel, type SocialBoostDoc } from './boost.model';
import { boostAccount, boostAccounts, boostablePosts, type BoostAccount, type BoostablePost } from './boost.posts';
import { boostView, totalOf, viewStatus } from './boost.view';

const DAY_MS = 24 * 60 * 60 * 1000;
/** How old figures may be before Meta is asked again: by itself, and when somebody asks for it. */
const LOOK_MS = 15 * 60 * 1000;
const REFRESH_MS = 60 * 1000;

const BOOST_TABLE: TableEntityConfig = {
  searchFields: ['account_name', 'caption'],
  sortFields: { created_at: 'created_at', daily_budget: 'daily_budget', end_at: 'end_at' },
  filterFields: { status: { type: 'enum' }, goal: { type: 'enum' } },
  defaultSort: { created_at: -1 },
};

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Meta's own words reach the marketer; anything else stays an internal error. */
const shown = (error: unknown): unknown =>
  error instanceof SocialApiError ? new GraphQLError(error.message, { extensions: { code: 'BAD_USER_INPUT' } }) : error;

async function load(id: string): Promise<SocialBoostDoc> {
  const doc = isValidObjectId(id) ? await SocialBoostModel.findById(id).lean<SocialBoostDoc>() : null;
  if (!doc) throw new GraphQLError('Boost not found', { extensions: { code: 'NOT_FOUND' } });
  return doc;
}

const view = async (id: string, now = new Date()) => boostView(await load(id), now);

const idsOf = (doc: SocialBoostDoc): MadeAd => ({ campaign_id: doc.campaign_id, adset_id: doc.adset_id, ad_id: doc.ad_id });

async function configOf(doc: SocialBoostDoc): Promise<AdsConfig> {
  const account = await boostAccount(doc.account_id);
  return requireAdsConfig(account?.env_entry_id);
}

/** What all boosts that are running may spend in a day, together. */
async function committedDaily(now = new Date()): Promise<number> {
  const running = await SocialBoostModel.find({ $or: [{ status: 'STARTING' }, { status: 'ACTIVE', end_at: { $gt: now } }] })
    .select('daily_budget')
    .lean();
  return running.reduce((sum, boost) => sum + boost.daily_budget, 0);
}

async function postOf(input: BoostInput): Promise<{ account: BoostAccount; post: BoostablePost }> {
  const account = await boostAccount(input.account_id);
  if (!account) badInput('account_id: pick a connected Instagram account that is linked to a Facebook Page');
  const post = (await boostablePosts()).find((p) => p.account_id === account.id && p.media_id === input.media_id);
  if (!post) badInput('media_id: that post is not one of this account’s published posts');
  return { account, post };
}

/**
 * A shared budget holds: this boost is counted with every other one of its key
 * before anything is made on Meta. It is already stored, so of two made at the
 * same moment each sees the other and the limit cannot be passed between them.
 */
async function assertSharedBudget(id: string, input: BoostInput): Promise<void> {
  if (!input.budget_key || !input.budget_limit) return;
  const shared = await SocialBoostModel.find({ budget_key: input.budget_key, status: { $ne: 'FAILED' } })
    .select('daily_budget days total_budget')
    .lean<Pick<SocialBoostDoc, 'daily_budget' | 'days' | 'total_budget'>[]>();
  const total = shared.reduce((sum, boost) => sum + totalOf(boost), 0);
  if (total <= input.budget_limit) return;
  const message = `budget: its boosts would spend ${total} together, and the limit is ${input.budget_limit}`;
  await SocialBoostModel.updateOne({ _id: id }, { $set: { status: 'FAILED', error: message } });
  badInput(message);
}

async function buildOnMeta(doc: SocialBoostDoc, input: BoostInput, account: BoostAccount, config: AdsConfig, now: Date) {
  try {
    const made = await createPausedAd(config, {
      name: `Duncit boost ${String(doc._id)}`,
      goal: input.goal,
      page_id: account.page_id,
      instagram_user_id: account.instagram_user_id,
      media_id: input.media_id,
      link_url: input.link_url,
      daily_budget: input.daily_budget,
      total_budget: input.total_budget,
      currency: doc.currency,
      cities: input.cities,
      age_min: input.age_min,
      age_max: input.age_max,
      start: now,
      // Moved to "now plus the days" when the ad is started; Meta only needs an end more than a day away here.
      end: new Date(now.getTime() + (input.days + 1) * DAY_MS),
    });
    await SocialBoostModel.updateOne({ _id: doc._id }, { $set: { ...made, status: 'PAUSED' } });
  } catch (error) {
    await SocialBoostModel.updateOne({ _id: doc._id }, { $set: { status: 'FAILED', error: reasonOf(error) } });
    logs.server.warn('social-boost', 'create', { boost: String(doc._id), msg: reasonOf(error) });
    throw shown(error);
  }
}

async function switchOn(doc: SocialBoostDoc, userId: string, now: Date): Promise<void> {
  const config = await configOf(doc);
  const end = doc.activated_at && doc.end_at ? new Date(doc.end_at) : new Date(now.getTime() + doc.days * DAY_MS);
  if (end <= now) badInput('this boost has ended; create a new one');
  // This boost is STARTING already, so it is in the sum.
  const committed = await committedDaily(now);
  if (committed > config.dailyCap) {
    badInput(`daily limit: running boosts would spend ${committed} a day, and the limit is ${config.dailyCap}`);
  }
  try {
    await startAd(config, idsOf(doc), end);
  } catch (error) {
    // The answer to the last step may have been lost after Meta took it, so the gate is shut again.
    await pauseAd(config, doc.campaign_id).catch((pauseError: unknown) =>
      logs.server.warn('social-boost', 'pauseAfterFailedStart', { boost: String(doc._id), msg: reasonOf(pauseError) })
    );
    throw error;
  }
  await SocialBoostModel.updateOne(
    { _id: doc._id },
    { $set: { status: 'ACTIVE', activated_at: doc.activated_at ?? now, activated_by: userId, end_at: end, error: '' } }
  );
}

async function refreshed(doc: SocialBoostDoc, asked: boolean, now: Date): Promise<void> {
  if (!doc.ad_id) return;
  const age = doc.read_at ? now.getTime() - new Date(doc.read_at).getTime() : Number.POSITIVE_INFINITY;
  if (age < (asked ? REFRESH_MS : LOOK_MS)) return;
  try {
    const reading = await readAd(await configOf(doc), idsOf(doc));
    await SocialBoostModel.updateOne({ _id: doc._id }, { $set: { ...reading, read_at: now, read_error: '' } });
  } catch (error) {
    // The last figures stay on screen, with the reason they are no newer.
    await SocialBoostModel.updateOne({ _id: doc._id }, { $set: { read_error: reasonOf(error) } });
  }
}

export const socialBoostService = {
  async setup() {
    const [account] = await boostAccounts();
    const base = { configured: false, has_account: Boolean(account), currency: '', daily_cap: 0, committed: 0, error: '' };
    const config = await adsConfig(account?.env_entry_id);
    if (!config) return base;
    const ready = { ...base, configured: true, daily_cap: config.dailyCap, committed: await committedDaily() };
    try {
      return { ...ready, currency: await adAccountCurrency(config) };
    } catch (error) {
      return { ...ready, error: reasonOf(error) };
    }
  },

  posts: () => boostablePosts(),

  async cities(q: string) {
    const query = q.trim();
    if (query.length < 2) return [];
    const [account] = await boostAccounts();
    try {
      return await searchCities(await requireAdsConfig(account?.env_entry_id), query);
    } catch (error) {
      throw shown(error);
    }
  },

  async table(input: TableQueryInput | null | undefined) {
    const { docs, total, page, page_size } = await runTableQuery<SocialBoostDoc>(SocialBoostModel, {}, input, BOOST_TABLE);
    const now = new Date();
    return { rows: docs.map((doc) => boostView(doc, now)), total, page, page_size };
  },

  async get(id: string, asked = false, now = new Date()) {
    await refreshed(await load(id), asked, now);
    return view(id, now);
  },

  /** Build the ad on Meta, paused. Nothing is spent until `start`. */
  async create(raw: unknown, userId: string, now = new Date()) {
    const input = parsedBoost(raw);
    const made = await SocialBoostModel.findOne({ request_id: input.request_id }).lean<SocialBoostDoc>();
    if (made) return boostView(made, now);
    const { account, post } = await postOf(input);
    const config = await requireAdsConfig(account.env_entry_id);
    if (input.daily_budget > config.dailyCap) badInput(`daily_budget: the daily limit is ${config.dailyCap}`);
    let doc: SocialBoostDoc;
    try {
      const currency = await adAccountCurrency(config);
      doc = (
        await SocialBoostModel.create({
          ...input,
          account_name: account.name,
          permalink: post.permalink,
          caption: post.caption,
          currency,
          created_by: userId,
        })
      ).toObject() as SocialBoostDoc;
    } catch (error) {
      // Two presses at once: the other one is making this ad.
      if (error instanceof mongo.MongoServerError && error.code === 11000) badInput('this boost is already being created');
      throw shown(error);
    }
    await assertSharedBudget(String(doc._id), input);
    await buildOnMeta(doc, input, account, config, now);
    return view(String(doc._id), now);
  },

  /** The step that spends money. */
  async start(id: string, userId: string, now = new Date()) {
    const current = await load(id);
    if (viewStatus(current, now) !== 'PAUSED') badInput('only a paused boost can be started');
    const doc = await SocialBoostModel.findOneAndUpdate({ _id: id, status: 'PAUSED' }, { $set: { status: 'STARTING' } }).lean<SocialBoostDoc>();
    if (!doc) badInput('this boost is already being started');
    try {
      await switchOn(doc, userId, now);
    } catch (error) {
      await SocialBoostModel.updateOne({ _id: id }, { $set: { status: 'PAUSED', error: reasonOf(error) } });
      throw shown(error);
    }
    logs.server.info('social-boost', 'start', { boost: id, by: userId, daily_budget: doc.daily_budget, days: doc.days });
    return view(id, now);
  },

  async pause(id: string, userId: string) {
    const doc = await load(id);
    if (!doc.campaign_id) badInput('this boost was never made on Meta, so there is nothing to pause');
    try {
      await pauseAd(await configOf(doc), doc.campaign_id);
    } catch (error) {
      throw shown(error);
    }
    await SocialBoostModel.updateOne({ _id: id }, { $set: { status: 'PAUSED' } });
    logs.server.info('social-boost', 'pause', { boost: id, by: userId });
    return view(id);
  },
};
