/**
 * The money rules of a boost, over an in-memory stand-in for its collection:
 * what is made is paused, only a paused boost starts, two starts cannot both
 * go through, the daily limit holds across boosts, and a failure never leaves
 * an ad running. Meta and the settings are faked.
 */
import { mongo } from 'mongoose';
import { runTableQuery } from '@utils/table-query';
import { SocialApiError } from '../../../providers/http';
import { adsConfig, requireAdsConfig } from '../../boost.config';
import { adAccountCurrency, createPausedAd, pauseAd, readAd, searchCities, startAd } from '../../boost.meta';
import { SocialBoostModel } from '../../boost.model';
import { boostAccount, boostAccounts, boostablePosts } from '../../boost.posts';
import { socialBoostService } from '../../boost.service';

jest.mock('@observability/log', () => ({ logs: { server: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@utils/table-query', () => ({ runTableQuery: jest.fn() }));
jest.mock('../../boost.config', () => ({ adsConfig: jest.fn(), requireAdsConfig: jest.fn() }));
jest.mock('../../boost.meta', () => ({
  adAccountCurrency: jest.fn(),
  createPausedAd: jest.fn(),
  pauseAd: jest.fn(),
  readAd: jest.fn(),
  searchCities: jest.fn(),
  startAd: jest.fn(),
}));
jest.mock('../../boost.posts', () => ({ boostAccount: jest.fn(), boostAccounts: jest.fn(), boostablePosts: jest.fn() }));

const NOW = new Date('2026-12-27T00:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const config = { adAccountId: '42', token: 't', version: 'v26.0', dailyCap: 200 };
const account = { id: 'acc1', name: 'duncit._', instagram_user_id: 'ig1', page_id: 'p1', env_entry_id: 'e1' };
const made = { campaign_id: 'c', adset_id: 's', ad_id: 'a' };
const input = {
  request_id: 'req-00000001',
  account_id: 'acc1',
  media_id: 'm1',
  goal: 'REACH',
  daily_budget: 150,
  days: 3,
  cities: [{ key: '1017', name: 'Ghaziabad' }],
  age_min: 18,
  age_max: 40,
};

type Row = Record<string, any>;
let rows: Row[] = [];

const matches = (row: Row, filter: Row): boolean =>
  Object.entries(filter).every(([key, want]) => {
    if (key === '$or') return (want as Row[]).some((one) => matches(row, one));
    if (want && typeof want === 'object' && '$gt' in want) return row[key] > want.$gt;
    if (want && typeof want === 'object' && '$ne' in want) return row[key] !== want.$ne;
    return String(row[key]) === String(want);
  });
const query = <T>(value: () => T) => {
  const chain = { select: () => chain, lean: () => Promise.resolve(value()) };
  return chain as never;
};
const copy = (row: Row | undefined) => (row ? { ...row } : null);
const newRow = (fields: Row): Row => ({
  _id: `6b0bd2a3b4d683873ae5${String(rows.length).padStart(4, '0')}`,
  status: 'CREATING',
  error: '',
  campaign_id: '',
  adset_id: '',
  ad_id: '',
  link_url: '',
  cities: [],
  segments: [],
  metrics: null,
  delivery_status: '',
  review_feedback: '',
  read_at: null,
  read_error: '',
  activated_at: null,
  end_at: null,
  created_at: NOW,
  ...fields,
});
const seed = (fields: Row) => {
  const row = newRow({ ...input, currency: 'INR', account_name: 'duncit._', ...made, status: 'PAUSED', ...fields });
  rows.push(row);
  return row;
};

beforeEach(() => {
  rows = [];
  jest.spyOn(SocialBoostModel, 'findOne').mockImplementation(((f: Row) => query(() => copy(rows.find((r) => matches(r, f))))) as never);
  jest.spyOn(SocialBoostModel, 'findById').mockImplementation(((id: string) => query(() => copy(rows.find((r) => r._id === id)))) as never);
  jest.spyOn(SocialBoostModel, 'find').mockImplementation(((f: Row) => query(() => rows.filter((r) => matches(r, f)))) as never);
  jest.spyOn(SocialBoostModel, 'create').mockImplementation((async (fields: Row) => {
    const row = newRow(fields);
    rows.push(row);
    return { toObject: () => ({ ...row }) };
  }) as never);
  jest.spyOn(SocialBoostModel, 'updateOne').mockImplementation((async (f: Row, update: { $set: Row }) => {
    Object.assign(rows.find((r) => matches(r, f)) ?? {}, update.$set);
  }) as never);
  jest.spyOn(SocialBoostModel, 'findOneAndUpdate').mockImplementation(((f: Row, update: { $set: Row }) =>
    query(() => {
      const row = rows.find((r) => matches(r, f));
      if (row) Object.assign(row, update.$set);
      return copy(row);
    })) as never);

  jest.mocked(boostAccount).mockResolvedValue(account);
  jest.mocked(boostAccounts).mockResolvedValue([account]);
  jest.mocked(boostablePosts).mockResolvedValue([
    { account_id: 'acc1', account_name: 'duncit._', media_id: 'm1', caption: 'Host a workshop', permalink: 'https://instagram.com/p/1', published_at: '' },
  ]);
  jest.mocked(adsConfig).mockResolvedValue(config);
  jest.mocked(requireAdsConfig).mockResolvedValue(config);
  jest.mocked(adAccountCurrency).mockResolvedValue('INR');
  jest.mocked(createPausedAd).mockResolvedValue(made);
  jest.mocked(startAd).mockResolvedValue(undefined);
  jest.mocked(pauseAd).mockResolvedValue(undefined);
});

afterEach(() => jest.restoreAllMocks());

describe('setting up', () => {
  it('says what is missing before any settings are saved', async () => {
    jest.mocked(adsConfig).mockResolvedValue(null);
    jest.mocked(boostAccounts).mockResolvedValue([]);
    await expect(socialBoostService.setup()).resolves.toEqual({
      configured: false,
      has_account: false,
      currency: '',
      daily_cap: 0,
      committed: 0,
      error: '',
    });
  });

  it('gives the currency, the limit and what running boosts take of it', async () => {
    seed({ status: 'ACTIVE', end_at: new Date(Date.now() + DAY), daily_budget: 60 });
    seed({ status: 'ACTIVE', end_at: new Date(Date.now() - DAY), daily_budget: 500 });
    seed({ status: 'STARTING', daily_budget: 40 });
    await expect(socialBoostService.setup()).resolves.toMatchObject({ configured: true, currency: 'INR', daily_cap: 200, committed: 100 });
  });

  it('passes on Meta’s reason when the ad account cannot be read', async () => {
    jest.mocked(adAccountCurrency).mockRejectedValue(new Error('Invalid OAuth access token'));
    await expect(socialBoostService.setup()).resolves.toMatchObject({ configured: true, currency: '', error: 'Invalid OAuth access token' });
  });

  it('searches cities from two letters, with Meta’s refusal shown as a bad request', async () => {
    await expect(socialBoostService.cities(' g ')).resolves.toEqual([]);
    expect(searchCities).not.toHaveBeenCalled();
    jest.mocked(searchCities).mockResolvedValueOnce([{ key: '1', name: 'Ghaziabad', region: 'UP' }]);
    await expect(socialBoostService.cities('Gha')).resolves.toHaveLength(1);
    jest.mocked(searchCities).mockRejectedValueOnce(new SocialApiError('Meta', 400, 'no permission', false));
    await expect(socialBoostService.cities('Gha')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('lists the boostable posts', async () => {
    await expect(socialBoostService.posts()).resolves.toHaveLength(1);
  });

  it('lists boosts as the table asks', async () => {
    const row = seed({});
    jest.mocked(runTableQuery).mockResolvedValue({ docs: [row], total: 1, page: 1, page_size: 10 } as never);
    const page = await socialBoostService.table({ page: 1 });
    expect(page).toMatchObject({ total: 1, page: 1, page_size: 10 });
    expect(page.rows[0]).toMatchObject({ id: row._id, total_budget: 450, status: 'PAUSED' });
  });
});

describe('creating', () => {
  it('makes a paused ad from the account’s own post and spends nothing', async () => {
    const boost = await socialBoostService.create(input, 'u1', NOW);
    expect(boost).toMatchObject({ status: 'PAUSED', caption: 'Host a workshop', currency: 'INR', total_budget: 450, verdict: 'NOT_STARTED' });
    expect(createPausedAd).toHaveBeenCalledWith(
      config,
      expect.objectContaining({ media_id: 'm1', page_id: 'p1', daily_budget: 150, start: NOW, end: new Date(NOW.getTime() + 4 * DAY) })
    );
    expect(startAd).not.toHaveBeenCalled();
    expect(rows[0]).toMatchObject({ campaign_id: 'c', created_by: 'u1' });
  });

  it('gives back the same boost for the same request', async () => {
    const first = await socialBoostService.create(input, 'u1', NOW);
    const again = await socialBoostService.create(input, 'u1', NOW);
    expect(again.id).toBe(first.id);
    expect(createPausedAd).toHaveBeenCalledTimes(1);
  });

  it('refuses an account, a post or a budget that is not allowed, making nothing', async () => {
    jest.mocked(boostAccount).mockResolvedValueOnce(null);
    await expect(socialBoostService.create(input, 'u1', NOW)).rejects.toThrow(/^account_id:/);
    await expect(socialBoostService.create({ ...input, media_id: 'someone-elses' }, 'u1', NOW)).rejects.toThrow(/^media_id:/);
    await expect(socialBoostService.create({ ...input, daily_budget: 201 }, 'u1', NOW)).rejects.toThrow('daily limit is 200');
    expect(rows).toEqual([]);
    expect(createPausedAd).not.toHaveBeenCalled();
  });

  it('keeps a failed boost with Meta’s reason', async () => {
    jest.mocked(createPausedAd).mockRejectedValue(new SocialApiError('Meta', 400, 'This post cannot be promoted', false));
    await expect(socialBoostService.create(input, 'u1', NOW)).rejects.toThrow('This post cannot be promoted');
    expect(rows[0]).toMatchObject({ status: 'FAILED', error: expect.stringContaining('This post cannot be promoted') });
  });

  it('tells a second press that the first is at work, and lets other faults through', async () => {
    jest.mocked(SocialBoostModel.create).mockRejectedValueOnce(Object.assign(new mongo.MongoServerError({}), { code: 11000 }) as never);
    await expect(socialBoostService.create(input, 'u1', NOW)).rejects.toThrow('already being created');
    jest.mocked(adAccountCurrency).mockRejectedValueOnce('down');
    await expect(socialBoostService.create(input, 'u1', NOW)).rejects.toBe('down');
  });
});

describe('faults that are not errors', () => {
  it('records whatever was thrown as the reason', async () => {
    jest.mocked(createPausedAd).mockRejectedValue('socket closed');
    await expect(socialBoostService.create(input, 'u1')).rejects.toBe('socket closed');
    expect(rows[0]).toMatchObject({ status: 'FAILED', error: 'socket closed' });
  });
});

describe('starting', () => {
  it('runs the ad for its days from now', async () => {
    const row = seed({});
    const boost = await socialBoostService.start(row._id, 'u1', NOW);
    expect(startAd).toHaveBeenCalledWith(config, made, new Date(NOW.getTime() + 3 * DAY));
    expect(boost).toMatchObject({ status: 'ACTIVE', activated_at: NOW.toISOString() });
    expect(row).toMatchObject({ activated_by: 'u1', error: '' });
  });

  it('keeps the first end when a paused boost is started again', async () => {
    const end = new Date(NOW.getTime() + DAY);
    const row = seed({ activated_at: new Date(NOW.getTime() - 2 * DAY), end_at: end });
    await socialBoostService.start(row._id, 'u1', NOW);
    expect(startAd).toHaveBeenCalledWith(config, made, end);
  });

  it('refuses a boost whose days are over', async () => {
    const row = seed({ activated_at: new Date(NOW.getTime() - 9 * DAY), end_at: new Date(NOW.getTime() - DAY) });
    await expect(socialBoostService.start(row._id, 'u1', NOW)).rejects.toThrow('has ended');
    expect(row.status).toBe('PAUSED');
    expect(startAd).not.toHaveBeenCalled();
  });

  it('holds the daily limit across boosts', async () => {
    seed({ status: 'ACTIVE', end_at: new Date(NOW.getTime() + DAY), daily_budget: 100 });
    const row = seed({ daily_budget: 101 });
    await expect(socialBoostService.start(row._id, 'u1', NOW)).rejects.toThrow('would spend 201 a day');
    expect(row).toMatchObject({ status: 'PAUSED', error: expect.stringContaining('daily limit') });
    expect(startAd).not.toHaveBeenCalled();
  });

  it('only starts a paused boost, once', async () => {
    const running = seed({ status: 'ACTIVE', end_at: new Date(NOW.getTime() + DAY) });
    await expect(socialBoostService.start(running._id, 'u1', NOW)).rejects.toThrow('only a paused boost');
    const row = seed({});
    jest.mocked(SocialBoostModel.findOneAndUpdate).mockReturnValueOnce(query(() => null));
    await expect(socialBoostService.start(row._id, 'u1', NOW)).rejects.toThrow('already being started');
    expect(startAd).not.toHaveBeenCalled();
  });

  it('shuts the campaign again when Meta fails on the way, even if that fails too', async () => {
    const row = seed({});
    jest.mocked(startAd).mockRejectedValue(new SocialApiError('Meta', 400, 'No payment method', false));
    jest.mocked(pauseAd).mockRejectedValue(new Error('offline'));
    await expect(socialBoostService.start(row._id, 'u1', NOW)).rejects.toThrow('No payment method');
    expect(pauseAd).toHaveBeenCalledWith(config, 'c');
    expect(row).toMatchObject({ status: 'PAUSED', activated_at: null });
  });

  it('answers not found for an unknown or malformed id', async () => {
    await expect(socialBoostService.start('6b0bd2a3b4d683873ae56ad9', 'u1')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(socialBoostService.pause('nope', 'u1')).rejects.toThrow('Boost not found');
  });
});

describe('a budget several boosts share', () => {
  const shared = (over: Row = {}) => ({ ...input, daily_budget: 100, days: 3, total_budget: 250, budget_key: 'workflow:w1', budget_limit: 500, ...over });
  const create = (over: Row = {}) => socialBoostService.create(shared(over), 'u1', NOW);

  it('takes boosts up to its limit and tells Meta what each may spend in all', async () => {
    await expect(create({ request_id: 'req-00000001' })).resolves.toMatchObject({ status: 'PAUSED', total_budget: 250 });
    await expect(create({ request_id: 'req-00000002' })).resolves.toMatchObject({ status: 'PAUSED' });
    expect(createPausedAd).toHaveBeenLastCalledWith(config, expect.objectContaining({ total_budget: 250 }));
  });

  it('refuses the one that would pass it before anything is made on Meta', async () => {
    seed({ request_id: 'req-other001', budget_key: 'workflow:w1', daily_budget: 100, days: 3, total_budget: null });
    await expect(create()).rejects.toThrow('budget: its boosts would spend 550 together, and the limit is 500');
    expect(createPausedAd).not.toHaveBeenCalled();
    expect(rows.at(-1)).toMatchObject({ status: 'FAILED', error: expect.stringContaining('the limit is 500') });
  });

  it('counts neither another budget nor a boost that was never made', async () => {
    seed({ request_id: 'req-other001', budget_key: 'workflow:w2', total_budget: 500 });
    seed({ request_id: 'req-other002', budget_key: 'workflow:w1', total_budget: 500, status: 'FAILED' });
    await expect(create()).resolves.toMatchObject({ status: 'PAUSED' });
  });
});

describe('pausing', () => {
  it('stops the campaign', async () => {
    const row = seed({ status: 'ACTIVE', end_at: new Date(Date.now() + DAY) });
    await expect(socialBoostService.pause(row._id, 'u1')).resolves.toMatchObject({ status: 'PAUSED' });
    expect(pauseAd).toHaveBeenCalledWith(config, 'c');
  });

  it('keeps the status when Meta does not stop it', async () => {
    const row = seed({ status: 'ACTIVE', end_at: new Date(Date.now() + DAY) });
    jest.mocked(pauseAd).mockRejectedValue(new SocialApiError('Meta', 500, 'try later', false));
    await expect(socialBoostService.pause(row._id, 'u1')).rejects.toThrow('try later');
    expect(row.status).toBe('ACTIVE');
  });

  it('has nothing to pause when the ad was never made', async () => {
    const row = seed({ status: 'FAILED', campaign_id: '', ad_id: '' });
    await expect(socialBoostService.pause(row._id, 'u1')).rejects.toThrow('nothing to pause');
  });
});

describe('reading the figures', () => {
  const reading = {
    delivery_status: 'ACTIVE',
    review_feedback: '',
    metrics: { spend: 90, impressions: 2000, reach: 1500, link_clicks: 4, frequency: 1.2 },
    segments: [],
  };
  const live = (over: Row = {}) => seed({ status: 'ACTIVE', activated_at: NOW, end_at: new Date(NOW.getTime() + 3 * DAY), ...over });
  const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60 * 1000);

  beforeEach(() => jest.mocked(readAd).mockResolvedValue(reading));

  it('asks Meta when the figures are old, and keeps them', async () => {
    const row = live();
    await expect(socialBoostService.get(row._id, false, NOW)).resolves.toMatchObject({ spend: 90, reach: 1500, read_at: NOW.toISOString() });
  });

  it('waits 15 minutes by itself and one minute when asked', async () => {
    const row = live({ read_at: minutesAgo(5) });
    await socialBoostService.get(row._id, false, NOW);
    expect(readAd).not.toHaveBeenCalled();
    await socialBoostService.get(row._id, true, NOW);
    expect(readAd).toHaveBeenCalledTimes(1);
  });

  it('keeps the last figures and says why they are no newer', async () => {
    const row = live({ read_at: minutesAgo(20), metrics: reading.metrics });
    jest.mocked(readAd).mockRejectedValue(new Error('rate limit'));
    await expect(socialBoostService.get(row._id, false, NOW)).resolves.toMatchObject({ spend: 90, read_error: 'rate limit' });
  });

  it('has nothing to ask about before the ad exists', async () => {
    const row = seed({ status: 'FAILED', ad_id: '' });
    await socialBoostService.get(row._id);
    expect(readAd).not.toHaveBeenCalled();
  });
});
