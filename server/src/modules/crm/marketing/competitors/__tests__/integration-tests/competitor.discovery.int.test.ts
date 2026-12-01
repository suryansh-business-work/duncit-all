jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('../../../igLeads/igLead.serper', () => ({ searchPlaces: jest.fn(), searchWeb: jest.fn(), serperReady: jest.fn() }));

import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import { searchPlaces, searchWeb, serperReady } from '../../../igLeads/igLead.serper';
import type { RunActor } from '../../../runs/marketingRun.service';
import { expireStaleSearches, startSearch } from '../../competitor.discovery';
import { CompetitorCandidateModel, CompetitorSearchModel } from '../../competitor.results.model';
import { saveCompetitorSettings } from '../../competitor.settings';
import { answered, business, competitor, gone, indexesReady, recordedRuns, refusal, refusedByAi, source, USER } from '../fixtures';

/** Finding competitors on the internet: the plan, the results, the picks held to them, and nobody offered twice. */

const chat = openaiChat as jest.Mock;
const web = searchWeb as jest.Mock;
const places = searchPlaces as jest.Mock;
const ready = serperReady as jest.Mock;
const ACTOR: RunActor = { kind: 'USER', id: USER, name: 'Asha' };
jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);

const hit = (link: string, title = 'Result', snippet = 'A snippet') => ({ link, title, snippet });
const PLAN = { queries: ['misfits alternatives', ' social games lucknow ', ''], place_query: '' };
const PICKS = { competitors: [{ name: 'Misfits', city: 'Delhi', why: 'Same crowd', fit: 90, refs: ['R1', 'R2'] }] };

/** The plan call answers this, the pick call that. */
const answer = (plan: unknown, picks: unknown) =>
  chat.mockImplementation(async ({ messages }: { messages: { content: string }[] }) => {
    const reply = messages[0]?.content.startsWith('You plan') ? plan : picks;
    return typeof reply === 'object' && reply !== null && 'ok' in reply ? reply : answered(reply);
  });
const asked = (index: number): string => chat.mock.calls[index][0].messages[1].content;

async function search(businessId: string, brief = '') {
  const { id, finished } = await startSearch(businessId, brief, ACTOR);
  await finished;
  return CompetitorSearchModel.findById(id).lean();
}

beforeAll(indexesReady, 60_000);
beforeEach(() => {
  chat.mockReset();
  answer(PLAN, PICKS);
  ready.mockReset().mockResolvedValue(true);
  places.mockReset().mockResolvedValue([]);
  web.mockReset().mockResolvedValue([hit('https://misfits.in/', 'Misfits'), hit('https://www.instagram.com/misfits/', 'Misfits (@misfits)')]);
});

describe('a search', () => {
  it('is planned from the business, run, and its picks wait on a person', async () => {
    const pods = await business({ name: 'Pods', description: 'Small meetups' });
    await competitor([pods], { name: 'Meetup' });
    await competitor([pods], { name: 'Forgotten', status: 'ARCHIVED' });
    const saved = await search(String(pods._id), 'Sports in Lucknow');
    expect(saved).toMatchObject({ status: 'DONE', found: 1, added: 1, queries: ['misfits alternatives', 'social games lucknow'], brief: 'Sports in Lucknow', created_by: USER, error: '' });
    expect(saved?.finished_at).toBeInstanceOf(Date);
    expect(asked(0)).toContain('Pods: Small meetups');
    expect(asked(0)).toContain('Already tracked: Meetup\nAsked for: Sports in Lucknow');
    expect(asked(1)).toContain('<untrusted source="search results">\n[R1] Misfits · https://misfits.in/ · A snippet');
    expect(web.mock.calls.map(([query]) => query)).toEqual(['misfits alternatives', 'social games lucknow']);
    expect(places).not.toHaveBeenCalled();
    expect(await CompetitorCandidateModel.find().lean()).toEqual([
      expect.objectContaining({ business_id: String(pods._id), name: 'Misfits', key: 'misfits', city: 'Delhi', why: 'Same crowd', fit_score: 90, status: 'NEW', website: 'https://misfits.in/', links: ['https://misfits.in/', 'https://www.instagram.com/misfits/'], snippet: 'A snippet', search_id: String(saved?._id) }),
    ]);
    const [run] = await recordedRuns();
    expect(run).toMatchObject({ name: 'Find competitors: Pods', trigger: 'USER', status: 'COMPLETED', actor: { kind: 'USER', id: USER, name: 'Asha' } });
    expect(run?.steps.map(({ key, output_summary }) => [key, output_summary])).toEqual([
      ['plan', 'misfits alternatives | social games lucknow'],
      ['search', '2 results'],
      ['pick', '1 picked'],
      ['save', '1 new'],
    ]);
  });

  it('looks on the map too when they are places, each result once and without our own pages', async () => {
    answer({ queries: ['cafes'], place_query: 'board game cafe lucknow' }, { competitors: [{ name: 'Dice Cafe', refs: ['R2'] }, { name: 'Board Room', refs: ['R3'] }] });
    web.mockResolvedValue([hit('https://misfits.in/'), hit('https://misfits.in/'), hit('https://duncit.com/about'), hit('https://mweb.DUNCIT.com/x'), hit('')]);
    const place = { title: 'Dice Cafe', address: 'Hazratganj', phone: '', website: 'https://dicecafe.in', category: 'Cafe', rating: 4, rating_count: 9, maps_url: 'https://www.google.com/maps?cid=1' };
    places.mockResolvedValue([place, { ...place, title: 'Board Room', website: '', address: '', maps_url: 'https://www.google.com/maps?cid=2' }, { ...place, website: '', maps_url: '' }]);
    const pods = await business();
    expect(await search(String(pods._id))).toMatchObject({ status: 'DONE', found: 2, added: 2 });
    expect(places).toHaveBeenCalledWith('board game cafe lucknow');
    const lines = asked(1).split('\n').filter((line) => line.startsWith('[R'));
    expect(lines).toEqual(['[R1] Result · https://misfits.in/ · A snippet', '[R2] Dice Cafe · https://dicecafe.in · Cafe · Hazratganj', '[R3] Board Room · https://www.google.com/maps?cid=2 · Cafe']);
    expect(await CompetitorCandidateModel.findOne({ name: 'Dice Cafe' }).lean()).toMatchObject({ website: 'https://dicecafe.in/', fit_score: null });
    expect(await CompetitorCandidateModel.findOne({ name: 'Board Room' }).lean()).toMatchObject({ website: '' });
  });

  it('asks for no picks when nothing was found', async () => {
    web.mockResolvedValue([]);
    expect(await search(String((await business())._id))).toMatchObject({ status: 'DONE', found: 0, added: 0 });
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it('keeps sixty results and as many picks as Settings say', async () => {
    await saveCompetitorSettings({ candidates_per_search: 5 }, USER);
    web.mockImplementation(async (query: string) => Array.from({ length: 40 }, (_unused, index) => hit(`https://${query.split(" ")[0]}${index}.in/`)));
    answer(PLAN, { competitors: Array.from({ length: 9 }, (_unused, index) => ({ name: `Company ${index}`, refs: [`R${index + 1}`] })) });
    expect(await search(String((await business())._id))).toMatchObject({ found: 5, added: 5 });
    expect(asked(1)).toContain('[R60]');
    expect(asked(1)).not.toContain('[R61]');
    expect(asked(1)).toContain('Pick at most 5.');
  });
});

describe('nobody is offered twice', () => {
  it('leaves out one that is tracked, by its name or by one of its accounts', async () => {
    const pods = await business();
    const tracked = await competitor([pods], { name: 'MIS-FITS' });
    await source('COMPETITOR', tracked._id, { key: 'X:other' });
    expect(await search(String(pods._id))).toMatchObject({ found: 1, added: 0 });
    const other = await business();
    const renamed = await competitor([other], { name: 'Playo' });
    await source('COMPETITOR', renamed._id, { key: 'INSTAGRAM:playo' });
    answer(PLAN, { competitors: [{ name: 'Playo Sports', refs: ['R1'] }] });
    web.mockResolvedValue([hit('https://www.instagram.com/playo/')]);
    expect(await search(String(other._id))).toMatchObject({ found: 1, added: 0 });
    expect(await CompetitorCandidateModel.countDocuments()).toBe(0);
  });

  it('never offers again one that was dismissed, but another business may be offered it', async () => {
    const pods = await business();
    await search(String(pods._id));
    await CompetitorCandidateModel.updateOne({}, { $set: { status: 'DISMISSED' } });
    expect(await search(String(pods._id))).toMatchObject({ status: 'DONE', added: 0 });
    expect(await CompetitorCandidateModel.find().lean()).toEqual([expect.objectContaining({ status: 'DISMISSED' })]);
    expect(await search(String((await business())._id))).toMatchObject({ added: 1 });
  });

  it('keeps one that has no address of its own', async () => {
    web.mockResolvedValue([hit('https://news.in/misfits-story', 'Story', 's'.repeat(900))]);
    answer(PLAN, { competitors: [{ name: 'Misfits', refs: ['R1'] }] });
    const pods = await business();
    expect(await search(String(pods._id))).toMatchObject({ added: 1 });
    const candidate = await CompetitorCandidateModel.findOne().lean();
    expect(candidate).toMatchObject({ website: '', links: [] });
    expect(candidate?.snippet).toHaveLength(400);
  });
});

describe('a search that fails', () => {
  it('says why, on the search and on its run', async () => {
    answer({ queries: [] }, PICKS);
    expect(await search(String((await business())._id))).toMatchObject({ status: 'FAILED', error: expect.stringContaining('could not plan a search') });
    answer(refusedByAi('AI is switched off.'), PICKS);
    expect(await search(String((await business())._id))).toMatchObject({ status: 'FAILED', error: 'AI is switched off.', found: 0 });
    answer(PLAN, PICKS);
    web.mockRejectedValue('Serper is down');
    expect(await search(String((await business())._id))).toMatchObject({ status: 'FAILED', error: 'Serper is down', queries: ['misfits alternatives', 'social games lucknow'] });
    expect((await recordedRuns()).map(({ status }) => status)).toEqual(['FAILED', 'FAILED', 'FAILED']);
  });

  it('lets the next one start', async () => {
    const id = String((await business())._id);
    web.mockRejectedValueOnce(new Error('down'));
    expect(await search(id)).toMatchObject({ status: 'FAILED' });
    expect(await search(id)).toMatchObject({ status: 'DONE' });
  });
});

describe('what is refused before it starts', () => {
  it('is a business that is gone, and a search without the key', async () => {
    expect(await refusal(startSearch(gone(), '', ACTOR))).toMatchObject({ code: 'NOT_FOUND' });
    ready.mockResolvedValue(false);
    expect(await refusal(startSearch(String((await business())._id), '', ACTOR))).toMatchObject({ code: 'NOT_CONFIGURED', message: expect.stringContaining('Serper') });
    expect(await CompetitorSearchModel.countDocuments()).toBe(0);
  });

  it('is a second one while one runs, for any business', async () => {
    let go: () => void = () => undefined;
    web.mockImplementation(() => new Promise((resolve) => (go = () => resolve([]))));
    const first = await startSearch(String((await business())._id), '', ACTOR);
    expect(await refusal(startSearch(String((await business())._id), '', ACTOR))).toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('already running') });
    web.mockResolvedValue([]);
    const running = setInterval(() => go(), 10);
    await first.finished;
    clearInterval(running);
    expect(await CompetitorSearchModel.countDocuments()).toBe(1);
  });

  it('says what went wrong when it cannot be recorded', async () => {
    const id = String((await business())._id);
    const create = jest.spyOn(CompetitorSearchModel, 'create').mockRejectedValueOnce(new Error('the database is down'));
    await expect(startSearch(id, '', ACTOR)).rejects.toThrow('the database is down');
    create.mockRestore();
  });

  it('is never a search a restart cut short: that one is failed first', async () => {
    const pods = await business();
    const stale = await CompetitorSearchModel.create({ business_id: String(pods._id), status: 'RUNNING' });
    await CompetitorSearchModel.collection.updateOne({ _id: stale._id }, { $set: { created_at: new Date(Date.now() - 16 * 60_000) } });
    expect(await search(String(pods._id))).toMatchObject({ status: 'DONE' });
    expect(await CompetitorSearchModel.findById(stale._id).lean()).toMatchObject({ status: 'FAILED', error: expect.stringContaining('restarted') });
  });

  it('leaves one that is still fresh alone', async () => {
    const fresh = await CompetitorSearchModel.create({ business_id: 'b1', status: 'RUNNING' });
    await expireStaleSearches();
    expect((await CompetitorSearchModel.findById(fresh._id).lean())?.status).toBe('RUNNING');
  });
});
