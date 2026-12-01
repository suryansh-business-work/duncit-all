jest.mock('../../readers', () => ({ readSource: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('../../../igLeads/igLead.serper', () => ({ searchPlaces: jest.fn(), searchWeb: jest.fn(), serperReady: jest.fn() }));
jest.mock('../../competitor.intel', () => ({ ...jest.requireActual('../../competitor.intel'), indexBusiness: jest.fn(), indexCompetitor: jest.fn(), ownKnowledge: jest.fn(async () => '') }));

import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import { searchWeb, serperReady } from '../../../igLeads/igLead.serper';
import { analysisPass, discoveryPass, syncPass } from '../../competitor.jobs';
import { CompetitorSourceModel } from '../../competitor.model';
import { CompetitorAnalysisModel, CompetitorSearchModel } from '../../competitor.results.model';
import { noRead, readOf } from '../../competitor.types';
import { readSource } from '../../readers';
import { postItem } from '../../readers/reader.posts';
import { answered, business, competitor, DAY, indexesReady, recordedRuns, refusal, reload, settingsWith, source } from '../fixtures';

/** What runs by itself: only what is due, never more than a pass holds, and each with its next date. */

const read = readSource as jest.Mock;
const chat = openaiChat as jest.Mock;
const settings = settingsWith({ sync_every_hours: 24, analysis_every_days: 7, discovery_every_days: 14 });
const HOUR = 3_600_000;
/** A pass is run at this moment: the reads themselves look at the clock, so it is the real one. */
const NOW = new Date();
const daysBefore = (days: number) => new Date(NOW.getTime() - days * DAY);
const later = (days: number) => daysBefore(-days);
jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);

beforeAll(indexesReady, 60_000);
beforeEach(() => {
  read.mockReset().mockResolvedValue(readOf('OFFICIAL_API', { metrics: { followers: 100 } }));
  chat.mockReset().mockImplementation(async () => answered({ summary: 'x', headline: 'They post more', queries: ['one'], points: [] }));
  (serperReady as jest.Mock).mockReset().mockResolvedValue(true);
  (searchWeb as jest.Mock).mockReset().mockResolvedValue([]);
});

describe('reading what is due', () => {
  it('reads only sources whose time has come, of businesses and competitors that are on', async () => {
    const pods = await business({ name: 'Pods' });
    const off = await business({ name: 'Off', is_active: false });
    const misfits = await competitor([pods], { name: 'Misfits' });
    const paused = await competitor([pods], { name: 'Paused', status: 'PAUSED' });
    const waiting = await competitor([pods], { name: 'Waiting' });
    await source('OWN', pods._id, { next_sync_at: NOW });
    await source('OWN', off._id);
    await source('COMPETITOR', misfits._id);
    const notDue = await source('COMPETITOR', misfits._id, { next_sync_at: later(1) });
    await source('COMPETITOR', paused._id);
    await source('COMPETITOR', waiting._id, { next_sync_at: later(1) });
    await source('COMPETITOR', waiting._id, { is_active: false });
    expect(await syncPass(settings, NOW)).toBe(2);
    expect(read.mock.calls.map(([asked]) => asked.subject)).toEqual(['Pods', 'Misfits']);
    expect((await reload.source(notDue._id)).status).toBe('NEW');
    const [run] = await recordedRuns();
    expect(run).toMatchObject({ name: 'Read competitors: 2 due', trigger: 'SCHEDULE', status: 'COMPLETED', actor: { kind: 'SYSTEM' } });
    expect(run?.steps.at(-1)).toMatchObject({ key: 'score', output_summary: '1 businesses' });
  });

  it('is nothing, and leaves no run, when nothing is due', async () => {
    const pods = await business();
    await source('OWN', pods._id, { next_sync_at: later(1) });
    expect(await syncPass(settings, NOW)).toBe(0);
    expect(await recordedRuns()).toEqual([]);
  });

  it('reads the six waiting longest in a pass, ours among them, and the rest at the next', async () => {
    const pods = await business({ name: 'Pods' });
    await source('OWN', pods._id, { next_sync_at: daysBefore(3) });
    await Promise.all(
      Array.from({ length: 7 }, async (_unused, index) => {
        const doc = await competitor([pods], { name: `Company ${index}` });
        await source('COMPETITOR', doc._id, { next_sync_at: daysBefore(index) });
        await source('COMPETITOR', doc._id, { next_sync_at: NOW });
      })
    );
    expect(await syncPass(settings, NOW)).toBe(6);
    const first = new Set(read.mock.calls.map(([asked]) => asked.subject));
    expect([...first].sort((a, b) => a.localeCompare(b))).toEqual(['Company 2', 'Company 3', 'Company 4', 'Company 5', 'Company 6', 'Pods']);
    read.mockClear();
    expect(await syncPass(settings, NOW)).toBe(2);
    expect(new Set(read.mock.calls.map(([asked]) => asked.subject))).toEqual(new Set(['Company 0', 'Company 1']));
  });

  it('never lets what is paused or switched off fill a pass', async () => {
    const pods = await business();
    const off = await business({ is_active: false });
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        const paused = await competitor([pods], { status: 'PAUSED' });
        await source('COMPETITOR', paused._id, { next_sync_at: daysBefore(30) });
        await source('OWN', off._id, { next_sync_at: daysBefore(30) });
      })
    );
    const active = await competitor([pods], { name: 'Active' });
    await source('COMPETITOR', active._id, { next_sync_at: NOW });
    expect(await syncPass(settings, NOW)).toBe(1);
    expect(read.mock.calls.map(([asked]) => asked.subject)).toEqual(['Active']);
  });

  it('is nothing for somebody with only a WhatsApp group due while reading groups is off', async () => {
    const pods = await business();
    const doc = await competitor([pods]);
    await source('COMPETITOR', doc._id, { kind: 'WHATSAPP_GROUP', key: 'WHATSAPP_GROUP:1@g.us' });
    expect(await syncPass(settingsWith({ read_whatsapp: false }), NOW)).toBe(0);
    expect(await recordedRuns()).toEqual([]);
    expect(await syncPass(settingsWith({ read_whatsapp: true }), NOW)).toBe(1);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('leaves a context that is fresh alone, and writes one that is not', async () => {
    const pods = await business();
    const written = async (name: string, hours: number) => {
      const doc = await competitor([pods], { name, context: { summary: 'Old words', input_hash: 'old', updated_at: new Date(Date.now() - hours * HOUR) } });
      await source('COMPETITOR', doc._id);
      return doc;
    };
    const fresh = await written('Fresh', 47);
    const stale = await written('Stale', 49);
    read.mockResolvedValue(readOf('OFFICIAL_API', { items: [postItem({ external_id: 'p1', kind: 'POST', text: 'Something new' })] }));
    await syncPass(settings, NOW);
    expect((await reload.competitor(fresh._id)).context?.summary).toBe('Old words');
    expect((await reload.competitor(stale._id)).context?.summary).toBe('x');
    const [run] = await recordedRuns();
    expect(new Map(run?.steps.map(({ key, output_summary }) => [key, output_summary])).get(`context-${String(fresh._id)}`)).toBe('RECENT');
  });

  it('does not ask a source that fails again at every pass: each failure waits longer', async () => {
    const doc = await competitor([await business()]);
    const row = await source('COMPETITOR', doc._id, { next_sync_at: NOW });
    read.mockResolvedValue(noRead('FAILED', 'OFFICIAL_API', 'Rate limited.'));
    /** How many times in a row it failed, and in how many hours it is asked again. */
    const standing = async () => {
      const { fails, next_sync_at } = await reload.source(row._id);
      return [fails, Math.round((Number(next_sync_at) - Date.now()) / HOUR)];
    };
    const timePasses = () => CompetitorSourceModel.updateOne({ _id: row._id }, { $set: { next_sync_at: NOW } });
    expect(await syncPass(settings, NOW)).toBe(1);
    expect(await standing()).toEqual([1, 48]);
    expect(await syncPass(settings, new Date(NOW.getTime() + 47 * HOUR))).toBe(0);
    await timePasses();
    expect(await syncPass(settings, NOW)).toBe(1);
    expect(await standing()).toEqual([2, 96]);
    await timePasses();
    read.mockResolvedValue(readOf('OFFICIAL_API', { metrics: { followers: 5 } }));
    expect(await syncPass(settings, NOW)).toBe(1);
    expect(await standing()).toEqual([0, 24]);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('leaves one a person is reading right now', async () => {
    const pods = await business();
    const doc = await competitor([pods], { sync_lock_until: new Date(Date.now() + 60_000) });
    await source('COMPETITOR', doc._id);
    expect(await syncPass(settings, NOW)).toBe(1);
    expect(read).not.toHaveBeenCalled();
  });
});

describe('comparing what is due', () => {
  const readable = async (over: Record<string, unknown> = {}) => {
    const pods = await business(over);
    await competitor([pods], { last_synced_at: NOW });
    return pods;
  };

  it('compares the one waiting longest, one a pass', async () => {
    const second = await readable({ name: 'Second', next_analysis_at: daysBefore(1) });
    const first = await readable({ name: 'First' });
    await readable({ name: 'Not yet', next_analysis_at: later(1) });
    await readable({ name: 'Off', is_active: false });
    expect(await analysisPass(NOW)).toBe(true);
    expect((await CompetitorAnalysisModel.find().lean()).map(({ business_id }) => business_id)).toEqual([String(first._id)]);
    expect(await analysisPass(NOW)).toBe(true);
    expect((await CompetitorAnalysisModel.find().sort({ _id: 1 }).lean()).map(({ business_id }) => business_id)).toEqual([String(first._id), String(second._id)]);
    expect(await analysisPass(NOW)).toBe(false);
    expect((await recordedRuns())[0]).toMatchObject({ trigger: 'SCHEDULE', actor: { kind: 'SYSTEM' } });
    expect(Number((await reload.business(first._id)).next_analysis_at)).toBeGreaterThan(Date.now() + 6 * 86_400_000);
  });

  it('looks again tomorrow where nobody was read yet, spending nothing', async () => {
    const pods = await business();
    await competitor([pods]);
    await competitor([pods], { last_synced_at: NOW, status: 'PAUSED' });
    expect(await analysisPass(NOW)).toBe(false);
    expect((await reload.business(pods._id)).next_analysis_at).toEqual(later(1));
    expect(chat).not.toHaveBeenCalled();
  });

  it('is nothing when no business is due', async () => {
    expect(await analysisPass(NOW)).toBe(false);
  });

  it('compares nothing a person is comparing already', async () => {
    await readable({ analysis_lock_until: new Date(Date.now() + 60_000) });
    expect(await analysisPass(NOW)).toBe(false);
    expect(await CompetitorAnalysisModel.countDocuments()).toBe(0);
    expect(chat).not.toHaveBeenCalled();
  });

  it('goes on to the next one due while a person is comparing the first', async () => {
    await readable({ name: 'Held', analysis_lock_until: new Date(Date.now() + 60_000) });
    const next = await readable({ name: 'Next', next_analysis_at: daysBefore(1), analysis_lock_until: new Date(Date.now() - 60_000) });
    expect(await analysisPass(NOW)).toBe(true);
    expect((await CompetitorAnalysisModel.find().lean()).map(({ business_id }) => business_id)).toEqual([String(next._id)]);
  });
});

describe('searching when it is due', () => {
  it('searches for the one waiting longest, and is due again after the settings’ days', async () => {
    const second = await business({ next_discovery_at: daysBefore(1) });
    const first = await business();
    await business({ next_discovery_at: later(3) });
    expect(await discoveryPass(settings, NOW)).toBe(true);
    expect((await reload.business(first._id)).next_discovery_at).toEqual(later(14));
    expect(await discoveryPass(settings, NOW)).toBe(true);
    expect(await discoveryPass(settings, NOW)).toBe(false);
    const searches = await CompetitorSearchModel.find().sort({ _id: 1 }).lean();
    expect(searches.map(({ business_id, status, brief, created_by }) => [business_id, status, brief, created_by])).toEqual([
      [String(first._id), 'DONE', '', ''],
      [String(second._id), 'DONE', '', ''],
    ]);
    expect((await recordedRuns())[0]).toMatchObject({ trigger: 'SCHEDULE', name: expect.stringContaining('Find competitors') });
  });

  it('is due again tomorrow when the search failed, and after the settings’ days once it works', async () => {
    const pods = await business();
    (searchWeb as jest.Mock).mockRejectedValueOnce(new Error('Serper is down'));
    jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    expect(await discoveryPass(settings, NOW)).toBe(true);
    expect(await CompetitorSearchModel.findOne().lean()).toMatchObject({ status: 'FAILED', error: 'Serper is down' });
    expect((await reload.business(pods._id)).next_discovery_at).toEqual(later(1));
    expect(await discoveryPass(settings, later(1))).toBe(true);
    expect((await reload.business(pods._id)).next_discovery_at).toEqual(later(15));
  });

  it('stays due while a person’s search runs, and is asked again at the next pass', async () => {
    const pods = await business();
    const running = await CompetitorSearchModel.create({ business_id: 'another', status: 'RUNNING' });
    expect((await refusal(discoveryPass(settings, NOW))).code).toBe('CONFLICT');
    expect((await reload.business(pods._id)).next_discovery_at).toBeNull();
    await CompetitorSearchModel.updateOne({ _id: running._id }, { $set: { status: 'DONE' } });
    expect(await discoveryPass(settings, NOW)).toBe(true);
    expect((await reload.business(pods._id)).next_discovery_at).toEqual(later(14));
  });
});
