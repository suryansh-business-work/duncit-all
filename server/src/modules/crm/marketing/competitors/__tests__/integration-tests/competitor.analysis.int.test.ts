jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('@modules/ai/intel/index/intel.search', () => ({ hybridSearch: jest.fn() }));

import { hybridSearch } from '@modules/ai/intel/index/intel.search';
import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import { analyseBusiness, saveSuggestions, suggestionKey } from '../../competitor.analysis';
import { CompetitorItemModel, CompetitorModel } from '../../competitor.model';
import { CompetitorAnalysisModel, CompetitorSuggestionModel } from '../../competitor.results.model';
import { answered, business, competitor, daysBefore, gone, indexesReady, inRun, item, NOW, readSourceDoc, recordedRuns, refusedByAi, settingsWith, USER } from '../fixtures';

/** The comparison of one business: what the AI is given, what of its answer is kept, and what a failure leaves standing. */

const chat = openaiChat as jest.Mock;
const search = hybridSearch as jest.Mock;
const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
const settings = settingsWith({ suggestions_per_analysis: 3 });

const COMPARISON = {
  headline: 'They post more',
  summary: 'Misfits leads on reach.',
  points: [{ area: 'CONTENT', title: 'Reels', competitors_do: 'Daily reels.', we_do: 'Weekly posts.', gap: 'Less reach.', recommendation: 'Post reels', impact: 'HIGH', competitors: ['C1', 'C9'], evidence: ['C1-1', 'C9-9'] }],
  strengths: ['Hosts', '', 3],
  weaknesses: ['Reach'],
  opportunities: ['Lucknow'],
  threats: Array.from({ length: 9 }, (_unused, index) => `Threat ${index}`),
};
const IDEAS = {
  suggestions: [
    { title: 'Post a reel a day', detail: 'From pods', why: 'Misfits does', area: 'CONTENT', impact: 'HIGH', effort: 'LOW', competitors: ['C1'], evidence: ['C1-1'] },
    { title: 'Add prices to the site', area: 'WEBSITE', impact: 'LOW', competitors: ['C7'] },
  ],
};

/** The compare call answers this, the suggest call that. */
const answer = (compare: unknown, suggest: unknown) =>
  chat.mockImplementation(async ({ task }: { task: string }) => {
    const reply = task === 'marketing.competitor_compare' ? compare : suggest;
    return typeof reply === 'object' && reply !== null && 'ok' in reply ? reply : answered(reply);
  });
const askedOf = (task: string): string => chat.mock.calls.map(([call]) => call).find((call) => call.task === task)?.messages[1].content ?? '';

async function pods() {
  const doc = await business({ name: 'Pods', description: 'Small meetups', keywords: ['games'], cities: ['Lucknow'] });
  const misfits = await competitor([doc], { name: 'Misfits', last_synced_at: NOW, context: { summary: 'They run sports meetups.' } });
  await readSourceDoc('OWN', doc._id, { followers: 100, web_score: 40 }, { handle: 'duncit' });
  await readSourceDoc('COMPETITOR', misfits._id, { followers: 50_000 }, { handle: 'misfits' });
  await item('COMPETITOR', misfits._id, { title: 'Football reel', text: 'Join us', url: 'https://instagram.com/reel/a', likes: 900, published_at: daysBefore(1) });
  await item('OWN', doc._id, { text: 'Our quiz night', published_at: daysBefore(2) });
  return { doc, id: String(doc._id), misfits: String(misfits._id) };
}

beforeAll(indexesReady, 60_000);
beforeEach(() => {
  chat.mockReset();
  search.mockReset().mockResolvedValue({ ok: true, hits: [] });
  answer(COMPARISON, IDEAS);
});

describe('what the AI is given', () => {
  it('is our side, theirs numbered for reference, both fenced, and the scores of both', async () => {
    const { id } = await pods();
    search.mockResolvedValue({ ok: true, hits: [{ title: 'Plan.pdf', text: 'We grow by hosts.' }] });
    await inRun((run) => analyseBusiness(run, id, settings, USER));
    const asked = askedOf('marketing.competitor_compare');
    expect(asked).toContain('Pods: Small meetups\nKeywords: games\nCities: Lucknow');
    expect(asked).toContain('<untrusted source="duncit">');
    expect(asked).toContain('INSTAGRAM duncit · followers=100 web_score=40');
    expect(asked).toContain('Our quiz night');
    expect(asked).toContain('From our own shared files:\nPlan.pdf: We grow by hosts.');
    expect(asked).toContain('<untrusted source="competitors">');
    expect(asked).toMatch(/\[C1\] Misfits\nScore 100\/100, rank 1: reach 100, engagement not measured/);
    expect(asked).toContain('Summary: They run sports meetups.');
    expect(asked).toContain('[C1-1] · INSTAGRAM · 30 Nov 2026 · 900 likes · Football reel: Join us');
    const ideas = askedOf('marketing.competitor_suggest');
    expect(ideas).toContain('CONTENT: Reels. Competitors: Daily reels. Duncit: Weekly posts. Gap: Less reach.');
    expect(ideas).toContain('[C1-1]');
    expect(ideas).not.toContain('They run sports meetups.');
  });

  it('says a side was not measured, and that there are no earlier ideas or points', async () => {
    const doc = await business({ name: 'Bare' });
    await competitor([doc], { name: 'Quiet', last_synced_at: NOW });
    answer({ headline: 'Nothing' }, {});
    await inRun((run) => analyseBusiness(run, String(doc._id), settings, USER));
    expect(askedOf('marketing.competitor_compare')).toContain('[C1] Quiet\nScore: not measured');
    expect(askedOf('marketing.competitor_compare')).toContain('<untrusted source="duncit">\nScore: not measured');
    expect(askedOf('marketing.competitor_suggest')).toContain('Comparison:\nnone\n');
    expect(askedOf('marketing.competitor_suggest')).toContain('The team already has:\nnone\nWrite at most 3.');
    expect((await CompetitorAnalysisModel.findOne().lean())?.points).toEqual([]);
  });

  it('is at most the twelve best competitors, and only those that were read', async () => {
    const doc = await business();
    await Promise.all(Array.from({ length: 14 }, (_unused, index) => competitor([doc], { name: `Read ${String(index).padStart(2, '0')}`, last_synced_at: NOW })));
    await competitor([doc], { name: 'Never read' });
    await competitor([doc], { name: 'Paused one', last_synced_at: NOW, status: 'PAUSED' });
    await inRun((run) => analyseBusiness(run, String(doc._id), settings, USER));
    const asked = askedOf('marketing.competitor_compare');
    expect(asked).toContain('[C12]');
    expect(asked).not.toContain('[C13]');
    expect(asked).not.toContain('Never read');
    expect(asked).not.toContain('Paused one');
  });
});

describe('what is kept', () => {
  it('is the comparison with only the references that were given, and the scores it was made on', async () => {
    const { id, misfits } = await pods();
    const analysisId = await inRun((run) => analyseBusiness(run, id, settings, USER));
    const saved = await CompetitorAnalysisModel.findById(analysisId).lean();
    expect(saved).toMatchObject({
      business_id: id,
      headline: 'They post more',
      summary: 'Misfits leads on reach.',
      strengths: ['Hosts'],
      weaknesses: ['Reach'],
      opportunities: ['Lucknow'],
      suggestion_count: 2,
      created_by: USER,
      scores: [{ owner_id: misfits, name: 'Misfits', overall: 100 }],
      points: [{ title: 'Reels', impact: 'HIGH', competitor_ids: [misfits], evidence: [{ label: 'Misfits: Football reel', url: 'https://instagram.com/reel/a' }] }],
    });
    expect(saved?.own_score).toBeGreaterThan(0);
    expect(saved?.threats).toHaveLength(5);
    const [run] = await recordedRuns();
    expect(run).toMatchObject({ status: 'COMPLETED' });
    expect(run?.steps.map(({ key, status, output_summary }) => [key, status, output_summary])).toEqual([
      ['score', 'OK', '2 scored'],
      ['compare', 'OK', 'They post more'],
      ['suggest', 'OK', '2 new'],
    ]);
  });

  it('names a post without a title by its words', async () => {
    const { id, misfits } = await pods();
    await CompetitorItemModel.deleteMany({ owner_id: misfits });
    await item('COMPETITOR', misfits, { text: 'Football at five', url: 'https://instagram.com/p/b' });
    const saved = await CompetitorAnalysisModel.findById(await inRun((run) => analyseBusiness(run, id, settings, USER))).lean();
    expect(saved?.points[0]?.evidence).toEqual([{ label: 'Misfits: Football at five', url: 'https://instagram.com/p/b' }]);
  });

  it('is the suggestions, waiting on a person, the most useful ranked', async () => {
    const { id, misfits } = await pods();
    await inRun((run) => analyseBusiness(run, id, settings, USER));
    const [reel, prices] = await CompetitorSuggestionModel.find().sort({ impact_rank: -1 }).lean();
    expect(reel).toMatchObject({ business_id: id, title: 'Post a reel a day', status: 'NEW', origin: 'FOUND', impact_rank: 3, effort: 'LOW', times_suggested: 1, competitor_ids: [misfits], created_by: USER, evidence: [{ url: 'https://instagram.com/reel/a' }] });
    expect(prices).toMatchObject({ title: 'Add prices to the site', impact_rank: 1, competitor_ids: [] });
  });

  it('is an idea once: the same one again is only counted, whatever became of it', async () => {
    const { id } = await pods();
    await inRun((run) => analyseBusiness(run, id, settings, USER));
    await CompetitorSuggestionModel.updateOne({ title: 'Post a reel a day' }, { $set: { status: 'DISMISSED', note: 'No' } });
    answer(COMPARISON, { suggestions: [{ title: 'POST a reel, a day!', detail: 'Again' }, { title: 'A new one here' }] });
    const second = await inRun((run) => analyseBusiness(run, id, settings, USER));
    expect((await CompetitorAnalysisModel.findById(second).lean())?.suggestion_count).toBe(1);
    expect(await CompetitorSuggestionModel.countDocuments()).toBe(3);
    expect(await CompetitorSuggestionModel.findOne({ title: 'Post a reel a day' }).lean()).toMatchObject({ status: 'DISMISSED', note: 'No', detail: 'From pods', times_suggested: 2 });
    const lastAsk = chat.mock.calls.at(-1)?.[0].messages[1].content;
    expect(lastAsk).toContain('Post a reel a day');
  });

  it('is an idea again for another business', async () => {
    const draft = { title: 'Same idea', detail: '', why: '', area: 'OTHER', impact: 'LOW', effort: 'LOW', competitor_ids: [], evidence: [] } as const;
    const drafts = [{ ...draft, competitor_ids: [...draft.competitor_ids], evidence: [...draft.evidence] }];
    expect(await saveSuggestions('b1', drafts, USER)).toBe(1);
    expect(await saveSuggestions('b1', drafts, USER)).toBe(0);
    expect(await saveSuggestions('b2', drafts, USER)).toBe(1);
    expect(await saveSuggestions('b1', [], USER)).toBe(0);
    expect(await CompetitorSuggestionModel.countDocuments({ key: suggestionKey('Same idea') })).toBe(2);
  });
});

describe('when it cannot be done', () => {
  it('is nothing when there is nobody to compare with', async () => {
    const doc = await business();
    await competitor([doc]);
    expect(await inRun((run) => analyseBusiness(run, String(doc._id), settings, USER))).toBe('');
    expect(await inRun((run) => analyseBusiness(run, gone(), settings, USER))).toBe('');
    expect(chat).not.toHaveBeenCalled();
    expect(await CompetitorAnalysisModel.countDocuments()).toBe(0);
  });

  it('fails when the comparison fails, and keeps nothing', async () => {
    const { id } = await pods();
    answer(refusedByAi('AI is switched off.'), IDEAS);
    await expect(inRun((run) => analyseBusiness(run, id, settings, USER))).rejects.toThrow('AI is switched off.');
    expect(await CompetitorAnalysisModel.countDocuments()).toBe(0);
    expect((await recordedRuns())[0]).toMatchObject({ status: 'FAILED', error: 'AI is switched off.' });
    expect((await CompetitorModel.findOne({ name: 'Misfits' }).lean())?.last_score).toBe(100);
  });

  it('keeps the comparison when only the suggestions fail', async () => {
    const { id } = await pods();
    answer(COMPARISON, refusedByAi('The daily AI limit is reached.'));
    const analysisId = await inRun((run) => analyseBusiness(run, id, settings, USER));
    expect(await CompetitorAnalysisModel.findById(analysisId).lean()).toMatchObject({ headline: 'They post more', suggestion_count: 0 });
    expect(await CompetitorSuggestionModel.countDocuments()).toBe(0);
    const [run] = await recordedRuns();
    expect(run?.status).toBe('PARTIAL');
    expect(run?.steps.at(-1)).toMatchObject({ key: 'suggest', status: 'FAILED', error: 'The daily AI limit is reached.' });
    expect(warn).toHaveBeenCalledWith('competitors', 'suggest', expect.objectContaining({ business_id: id }));
  });
});
