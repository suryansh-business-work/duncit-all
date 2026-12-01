jest.mock('@config/url-configs', () => ({ ...jest.requireActual('@config/url-configs'), getUrlConfigs: jest.fn() }));
jest.mock('@modules/platform/settings/settings.service', () => ({ settingsService: { getBranding: jest.fn(async () => ({ app_name: 'Duncit' })) } }));

import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { SocialAccountModel } from '../../../social/social.model';
import { ensureFirstBusiness } from '../../competitor.first';
import { CompetitorBusinessModel, CompetitorSourceModel } from '../../competitor.model';
import { competitorService } from '../../competitor.service';
import { CompetitorSettingsModel, loadCompetitorSettings, saveCompetitorSettings } from '../../competitor.settings';
import { business, gone, indexesReady, USER } from '../fixtures';

/** The first business: made once from settings, so the section does not open on nothing, and never again. */

const urls = getUrlConfigs as jest.Mock;
/** A channel as YouTube names it: its id, which is what its Data API is asked by. */
const CHANNEL = 'UCabcdefghijklmnopqrstuv';
const account = (platform: string, handle: string, over: Record<string, unknown> = {}) => SocialAccountModel.create({ provider: platform, platform, external_id: gone(), name: `Duncit ${platform}`, handle, ...over });

beforeAll(indexesReady, 60_000);
beforeEach(() => urls.mockReset().mockResolvedValue({ websiteUrl: 'https://duncit.com' }));

it('is the app’s own name, its website and every connected account', async () => {
  await account('YOUTUBE', '@duncit', { external_id: CHANNEL });
  await account('INSTAGRAM', 'duncit');
  await account('X', 'duncit', { status: 'EXPIRED' });
  await ensureFirstBusiness();
  const [first, ...others] = await CompetitorBusinessModel.find().lean();
  expect(others).toEqual([]);
  expect(first).toMatchObject({ name: 'Duncit', is_active: true, weights: null });
  const sources = await CompetitorSourceModel.find().sort({ _id: 1 }).lean();
  expect(sources.map(({ owner, owner_id, kind, handle, label }) => [owner, owner_id, kind, handle, label])).toEqual([
    ['OWN', String(first?._id), 'WEBSITE', 'duncit.com', ''],
    ['OWN', String(first?._id), 'INSTAGRAM', 'duncit', 'Duncit INSTAGRAM'],
    ['OWN', String(first?._id), 'YOUTUBE', CHANNEL, 'Duncit YOUTUBE'],
  ]);
  expect((await CompetitorSettingsModel.findOne().lean())?.first_business_at).toBeInstanceOf(Date);
});

it('is made once, and does not come back when it is deleted', async () => {
  await ensureFirstBusiness();
  await ensureFirstBusiness();
  expect(await CompetitorBusinessModel.countDocuments()).toBe(1);
  await CompetitorBusinessModel.deleteMany({});
  await ensureFirstBusiness();
  expect(await CompetitorBusinessModel.countDocuments()).toBe(0);
});

it('is made once when two people open the section at the same moment', async () => {
  await Promise.all([ensureFirstBusiness(), ensureFirstBusiness()]);
  expect(await CompetitorBusinessModel.countDocuments()).toBe(1);
});

it('is not made when there is a business already', async () => {
  await business({ name: 'Pods' });
  await ensureFirstBusiness();
  expect((await CompetitorBusinessModel.find().lean()).map(({ name }) => name)).toEqual(['Pods']);
  expect(await CompetitorSettingsModel.countDocuments()).toBe(0);
});

it('is made after settings were saved, and leaves them as they were', async () => {
  await saveCompetitorSettings({ sync_every_hours: 48 }, USER);
  await ensureFirstBusiness();
  expect(await CompetitorBusinessModel.countDocuments()).toBe(1);
  expect((await loadCompetitorSettings()).sync_every_hours).toBe(48);
});

it('has no website when the address in settings is not one', async () => {
  urls.mockResolvedValue({ websiteUrl: 'http://localhost:2000' });
  await ensureFirstBusiness();
  expect(await CompetitorBusinessModel.countDocuments()).toBe(1);
  expect(await CompetitorSourceModel.countDocuments()).toBe(0);
});

it('is kept when one of its accounts cannot be added', async () => {
  const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
  await account('INSTAGRAM', 'duncit');
  const add = jest.spyOn(competitorService, 'addSource').mockRejectedValueOnce(new Error('taken'));
  await ensureFirstBusiness();
  add.mockRestore();
  expect((await CompetitorSourceModel.find().lean()).map(({ kind }) => kind)).toEqual(['INSTAGRAM']);
  expect(warn).toHaveBeenCalledWith('competitors', 'firstBusiness', expect.objectContaining({ business_id: expect.any(String) }));
});

it('says what went wrong when it cannot be claimed', async () => {
  const update = jest.spyOn(CompetitorSettingsModel, 'updateOne').mockRejectedValueOnce(new Error('the database is down') as never);
  await expect(ensureFirstBusiness()).rejects.toThrow('the database is down');
  update.mockRestore();
  expect(await CompetitorBusinessModel.countDocuments()).toBe(0);
});
