jest.mock('../../readers', () => ({ readSource: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('../../competitor.intel', () => ({ ...jest.requireActual('../../competitor.intel'), indexBusiness: jest.fn(), indexCompetitor: jest.fn(), ownKnowledge: jest.fn(async () => '') }));

import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import type { RunActor } from '../../../runs/marketingRun.service';
import { indexBusiness, indexCompetitor } from '../../competitor.intel';
import { inBackground, startAnalysis, startBusinessSync, startCompetitorSync } from '../../competitor.jobs';
import { CompetitorBusinessModel, CompetitorModel } from '../../competitor.model';
import { CompetitorAnalysisModel, CompetitorScoreModel } from '../../competitor.results.model';
import { saveCompetitorSettings } from '../../competitor.settings';
import { readOf } from '../../competitor.types';
import { readSource } from '../../readers';
import { postItem } from '../../readers/reader.posts';
import { answered, business, competitor, DAY, gone, indexesReady, NOW, recordedRuns, refusal, refusedByAi, reload, source, until, USER } from '../fixtures';

/** What a person starts: reading one competitor, reading a whole business, and comparing it — one of each at a time. */

const read = readSource as jest.Mock;
const chat = openaiChat as jest.Mock;
const ACTOR: RunActor = { kind: 'USER', id: USER, name: 'Asha' };
const CONTEXT = { summary: 'They run sports meetups.' };
const COMPARISON = { headline: 'They post more', points: [] };

const ahead = (ms = 60_000) => new Date(Date.now() + ms);
const past = () => new Date(Date.now() - 1000);
/** Answers the AI after this is opened, so a job can be looked at while it runs. */
function gate() {
  let open: () => void = () => undefined;
  const closed = new Promise<void>((resolve) => (open = resolve));
  return { closed, open: () => open() };
}

async function misfits(over: Record<string, unknown> = {}) {
  const pods = await business({ name: 'Pods' });
  const doc = await competitor([pods], { name: 'Misfits', ...over });
  await source('COMPETITOR', doc._id);
  return { pods, podsId: String(pods._id), doc, id: String(doc._id) };
}

beforeAll(indexesReady, 60_000);
beforeEach(() => {
  read.mockReset().mockResolvedValue(readOf('OFFICIAL_API', { metrics: { followers: 100 }, items: [postItem({ external_id: 'p1', kind: 'POST', text: 'Hi' })] }));
  chat.mockReset().mockImplementation(async ({ task }: { task: string }) => answered(task === 'marketing.competitor_context' ? CONTEXT : COMPARISON));
});

describe('reading a competitor', () => {
  it('reads it, understands it, scores its businesses and tells Intel', async () => {
    const { id, podsId } = await misfits();
    const { finished } = await startCompetitorSync(id, ACTOR);
    await finished;
    const [run] = await recordedRuns();
    expect(run).toMatchObject({ name: 'Read Misfits', status: 'COMPLETED', trigger: 'USER', actor: { kind: 'USER', id: USER } });
    expect(run?.steps.map(({ key, output_summary }) => [key.replace(/-.*/, ''), output_summary])).toEqual([
      ['source', 'OK · 1 new'],
      ['context', 'UPDATED'],
      ['score', '1 businesses'],
    ]);
    expect(await reload.competitor(id)).toMatchObject({ sync_lock_until: null, context: { summary: 'They run sports meetups.' }, last_score: expect.any(Number) });
    expect(await CompetitorScoreModel.countDocuments({ business_id: podsId })).toBe(2);
    expect((indexCompetitor as jest.Mock).mock.calls.map(([competitorId]) => competitorId)).toEqual([id]);
    expect((indexBusiness as jest.Mock).mock.calls.map(([businessId]) => businessId)).toEqual([podsId]);
  });

  it('writes its context again, however fresh the last one is, since a person asked', async () => {
    const { id } = await misfits({ context: { summary: 'Old words', input_hash: 'old', updated_at: new Date() } });
    await (await startCompetitorSync(id, ACTOR)).finished;
    expect((await reload.competitor(id)).context?.summary).toBe('They run sports meetups.');
  });

  it('reads one that is paused, since a person asked', async () => {
    const { id } = await misfits({ status: 'PAUSED' });
    await (await startCompetitorSync(id, ACTOR)).finished;
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('is refused when it is gone, archived, or being read already', async () => {
    expect(await refusal(startCompetitorSync(gone(), ACTOR))).toMatchObject({ code: 'NOT_FOUND', message: 'This competitor is no longer tracked.' });
    const { id } = await misfits({ status: 'ARCHIVED' });
    expect((await refusal(startCompetitorSync(id, ACTOR))).code).toBe('NOT_FOUND');
    await CompetitorModel.updateOne({ _id: id }, { $set: { status: 'ACTIVE', sync_lock_until: ahead() } });
    expect(await refusal(startCompetitorSync(id, ACTOR))).toMatchObject({ code: 'CONFLICT', message: 'This competitor is being read already.' });
    expect(await recordedRuns()).toEqual([]);
  });

  it('is done when a lease a crash left behind has run out', async () => {
    const { id } = await misfits({ sync_lock_until: past() });
    await (await startCompetitorSync(id, ACTOR)).finished;
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('is read once when two start at the same moment', async () => {
    const { id } = await misfits();
    const started = await Promise.all([startCompetitorSync(id, ACTOR), startCompetitorSync(id, ACTOR)]);
    await Promise.all(started.map(({ finished }) => finished));
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('lets go of it when it fails', async () => {
    const { id } = await misfits();
    read.mockRejectedValue(new Error('the database is down'));
    const { finished } = await startCompetitorSync(id, ACTOR);
    await expect(finished).rejects.toThrow('the database is down');
    expect((await reload.competitor(id)).sync_lock_until).toBeNull();
    expect((await recordedRuns())[0]).toMatchObject({ status: 'FAILED' });
  });
});

describe('reading a whole business', () => {
  it('reads our own accounts first, then each active competitor by name', async () => {
    const { pods, podsId, id } = await misfits();
    const alpha = await competitor([pods], { name: 'Alpha' });
    await source('COMPETITOR', alpha._id, { label: 'Alpha’s' });
    await source('OWN', pods._id, { label: 'Ours' });
    const paused = await competitor([pods], { name: 'Paused', status: 'PAUSED' });
    await source('COMPETITOR', paused._id);
    await (await startBusinessSync(podsId, ACTOR)).finished;
    expect(read.mock.calls.map(([asked]) => asked.subject)).toEqual(['Pods', 'Alpha', 'Misfits']);
    expect((await recordedRuns())[0]).toMatchObject({ name: 'Read everyone in Pods', status: 'COMPLETED' });
    expect((indexCompetitor as jest.Mock).mock.calls.map(([indexed]) => indexed)).toEqual([String(alpha._id), id]);
    expect(await reload.business(podsId)).toMatchObject({ sync_lock_until: null, last_synced_at: expect.any(Date) });
  });

  it('reads our own accounts in our own city', async () => {
    const pods = await business({ cities: ['Lucknow', 'Pune'] });
    await source('OWN', pods._id);
    await (await startBusinessSync(String(pods._id), ACTOR)).finished;
    expect(read.mock.calls[0][0]).toMatchObject({ city: 'Lucknow' });
  });

  it('stops before the next competitor when it is cancelled', async () => {
    const { pods, podsId } = await misfits();
    const alpha = await competitor([pods], { name: 'Alpha' });
    await source('COMPETITOR', alpha._id);
    const { MarketingRunModel } = await import('../../../runs/marketingRun.model');
    read.mockImplementation(async () => {
      await MarketingRunModel.updateMany({}, { $set: { cancel_requested: true } });
      return readOf('OFFICIAL_API', {});
    });
    await (await startBusinessSync(podsId, ACTOR)).finished;
    expect(read.mock.calls.map(([asked]) => asked.subject)).toEqual(['Alpha']);
    expect((await recordedRuns())[0]?.status).toBe('CANCELLED');
  });

  it('is refused when it is gone or being read already, and leaves a competitor that is', async () => {
    expect(await refusal(startBusinessSync(gone(), ACTOR))).toMatchObject({ code: 'NOT_FOUND' });
    const { podsId, id } = await misfits();
    await CompetitorBusinessModel.updateOne({ _id: podsId }, { $set: { sync_lock_until: ahead() } });
    expect(await refusal(startBusinessSync(podsId, ACTOR))).toMatchObject({ code: 'CONFLICT', message: 'This business is being read already.' });
    await CompetitorBusinessModel.updateOne({ _id: podsId }, { $set: { sync_lock_until: null } });
    const lease = ahead();
    await CompetitorModel.updateOne({ _id: id }, { $set: { sync_lock_until: lease } });
    await (await startBusinessSync(podsId, ACTOR)).finished;
    expect(read).not.toHaveBeenCalled();
    expect((await reload.competitor(id)).sync_lock_until).toEqual(lease);
  });

  it('skips our own side when somebody started on it meanwhile', async () => {
    const { podsId, pods } = await misfits();
    await source('OWN', pods._id);
    const started = await Promise.all([startBusinessSync(podsId, ACTOR), startBusinessSync(podsId, ACTOR)]);
    await Promise.all(started.map(({ finished }) => finished));
    expect(read.mock.calls.filter(([asked]) => asked.subject === 'Pods')).toHaveLength(1);
  });

  it('lets go of it when it fails', async () => {
    const { podsId, pods } = await misfits();
    await source('OWN', pods._id);
    read.mockRejectedValue(new Error('down'));
    await expect((await startBusinessSync(podsId, ACTOR)).finished).rejects.toThrow('down');
    expect((await reload.business(podsId)).sync_lock_until).toBeNull();
  });
});

describe('comparing', () => {
  const ready = () => misfits({ last_synced_at: NOW });
  /** In how many days it is due again. */
  const dueIn = async (id: string): Promise<number> => Math.round((Number((await reload.business(id)).next_analysis_at) - Date.now()) / DAY);

  it('keeps the comparison, says when the next is due, and tells Intel', async () => {
    const { podsId } = await ready();
    await saveCompetitorSettings({ analysis_every_days: 9 }, USER);
    const analysisId = await (await startAnalysis(podsId, ACTOR)).finished;
    expect(await CompetitorAnalysisModel.findById(analysisId).lean()).toMatchObject({ headline: 'They post more', created_by: USER });
    expect(await reload.business(podsId)).toMatchObject({ analysis_error: '', analysis_lock_until: null, last_analysis_at: expect.any(Date) });
    expect(await dueIn(podsId)).toBe(9);
    expect((await recordedRuns())[0]).toMatchObject({ name: 'Competitors vs Duncit: Pods', trigger: 'USER' });
    expect(indexBusiness).toHaveBeenCalledWith(podsId);
  });

  it('is refused while one runs, and can start again when it ends', async () => {
    const { podsId } = await ready();
    const held = gate();
    chat.mockImplementation(async () => {
      await held.closed;
      return answered(COMPARISON);
    });
    const { finished } = await startAnalysis(podsId, ACTOR);
    expect(await refusal(startAnalysis(podsId, ACTOR))).toMatchObject({ code: 'CONFLICT', message: 'This business is being compared already.' });
    held.open();
    await finished;
    await (await startAnalysis(podsId, ACTOR)).finished;
    expect(await CompetitorAnalysisModel.countDocuments()).toBe(2);
  });

  it('is refused for a business that is gone', async () => {
    expect(await refusal(startAnalysis(gone(), ACTOR))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('says there was nobody to compare with, and is due again tomorrow', async () => {
    const { podsId } = await misfits();
    expect(await (await startAnalysis(podsId, { kind: 'SYSTEM' })).finished).toBe('');
    expect(await reload.business(podsId)).toMatchObject({ analysis_error: expect.stringContaining('nothing to compare with'), last_analysis_at: null, analysis_lock_until: null });
    expect(await dueIn(podsId)).toBe(1);
  });

  it('says why it failed, and is due again tomorrow rather than after the settings’ days', async () => {
    const { podsId } = await ready();
    chat.mockResolvedValue(refusedByAi('AI is switched off.'));
    await expect((await startAnalysis(podsId, ACTOR)).finished).rejects.toThrow('AI is switched off.');
    expect(await reload.business(podsId)).toMatchObject({ analysis_error: 'AI is switched off.', last_analysis_at: null, analysis_lock_until: null });
    expect(await dueIn(podsId)).toBe(1);
    chat.mockRejectedValue('a plain word'.repeat(60));
    await expect((await startAnalysis(podsId, ACTOR)).finished).rejects.toBeDefined();
    expect((await reload.business(podsId)).analysis_error).toHaveLength(300);
  });
});

describe('work that goes on after the answer', () => {
  it('logs its failure and takes nothing down', async () => {
    const logged = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    inBackground(Promise.reject(new Error('it broke')), 'sync');
    inBackground(Promise.resolve('done'), 'sync');
    await until(() => logged.mock.calls.length > 0);
    expect(logged.mock.calls).toEqual([['competitors', 'sync', expect.objectContaining({ msg: 'sync failed' })]]);
  });
});
