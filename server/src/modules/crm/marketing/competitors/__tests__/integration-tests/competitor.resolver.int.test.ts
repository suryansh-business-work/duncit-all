jest.mock('../../competitor.jobs', () => ({ ...jest.requireActual('../../competitor.jobs'), startAnalysis: jest.fn(), startBusinessSync: jest.fn(), startCompetitorSync: jest.fn() }));
jest.mock('../../competitor.intel', () => ({ ...jest.requireActual('../../competitor.intel'), indexEverything: jest.fn(async () => 0), unindexEverything: jest.fn(async () => undefined) }));
jest.mock('../../competitor.first', () => ({ ensureFirstBusiness: jest.fn() }));
jest.mock('../../../igLeads/igLead.serper', () => ({ searchPlaces: jest.fn(), searchWeb: jest.fn(async () => []), serperReady: jest.fn() }));
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('../../competitor.whatsapp', () => ({ ...jest.requireActual('../../competitor.whatsapp'), whatsappConnected: jest.fn() }));

import { ApolloServer } from '@apollo/server';
import type { GraphQLContext } from '@context';
import { IntelDocumentModel } from '@modules/ai/intel/index/intelDocument.model';
import { tableQueryTypeDefs } from '@modules/table-query.schema';
import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import { serperReady } from '../../../igLeads/igLead.serper';
import { SocialAccountModel } from '../../../social/social.model';
import { ensureFirstBusiness } from '../../competitor.first';
import { indexEverything, unindexEverything } from '../../competitor.intel';
import { startAnalysis, startBusinessSync, startCompetitorSync } from '../../competitor.jobs';
import { CompetitorModel, CompetitorSourceModel } from '../../competitor.model';
import { CompetitorAnalysisModel, CompetitorCandidateModel, CompetitorSearchModel, CompetitorSuggestionModel } from '../../competitor.results.model';
import { competitorResolvers } from '../../competitor.resolver';
import { competitorTypeDefs } from '../../competitor.schema';
import { whatsappConnected } from '../../competitor.whatsapp';
import { answered, as, business, competitor, gone, indexesReady, item, NOW, readSourceDoc, until, USER } from '../fixtures';

/** The section as the console asks for it: every answer fits its schema, and every press starts what it says. */

const server = new ApolloServer<GraphQLContext>({
  typeDefs: ['type Query { _empty: Boolean } type Mutation { _empty: Boolean }', tableQueryTypeDefs, competitorTypeDefs],
  resolvers: competitorResolvers as never,
});
const manager = as('MARKETING_MANAGER');

interface Answer {
  data: Record<string, never> | null;
  errors: { message: string; code: string }[];
}
/** One operation run through the schema, as a manager. */
async function ask(query: string, variables: Record<string, unknown> = {}): Promise<Answer> {
  const { body } = await server.executeOperation({ query, variables }, { contextValue: manager });
  if (body.kind !== 'single') throw new Error('One answer was expected.');
  const { data, errors } = body.singleResult;
  return { data: (data ?? null) as Answer['data'], errors: (errors ?? []).map(({ message, extensions }) => ({ message, code: String(extensions?.code) })) };
}

const BUSINESS = 'id name description keywords cities weights { key weight } is_active syncing comparing analysis_error last_synced_at last_analysis_at next_analysis_at';
const COMPETITOR = 'id name description notes city logo_url business_ids status origin context { summary offers updated_at } context_error source_count failing_sources last_score syncing last_synced_at created_at';
const SOURCE = 'id owner owner_id kind url handle label origin is_active status read_by message profile { name bio picture_url website } metrics { followers rating web_score } checks { key passed } last_synced_at next_sync_at';
const ITEM = 'id owner owner_id owner_name source_kind kind title text url media_type published_at likes comments views hashtags first_seen_at';
const ANALYSIS = 'id business_id headline summary points { area title impact competitor_ids evidence { label url } } strengths scores { owner_id name overall } own_score suggestion_count run_id created_at';
const RANKED = 'owner owner_id name overall rank coverage_pct dimensions { key score weight } metrics { followers rating messages_per_week }';
const SUGGESTION = 'id business_id business_name title detail why area impact effort status origin competitor_ids competitor_names evidence { label url } assignee_id assignee_name due_at note times_suggested done_at created_at';
const SETTINGS = 'sync_enabled sync_every_hours intel_index weights { key weight } search_ready instagram_ready youtube_ready whatsapp_ready intel_documents';

async function stage() {
  const pods = await business({ name: 'Pods' });
  const doc = await competitor([pods], { name: 'Misfits', last_synced_at: NOW, context: { summary: 'They play.', offers: ['Passes'], updated_at: NOW } });
  await readSourceDoc('COMPETITOR', doc._id, { followers: 100 }, { facts: { https: true } });
  await readSourceDoc('OWN', pods._id, { followers: 10, web_score: 50 });
  await item('COMPETITOR', doc._id, { text: 'Football', published_at: new Date(), likes: 5 });
  await CompetitorAnalysisModel.create({ business_id: String(pods._id), headline: 'They post more', points: [{ title: 'Reels', evidence: [{ label: 'A', url: 'https://a.in' }] }] });
  await CompetitorSuggestionModel.create({ business_id: String(pods._id), title: 'Post reels', key: 'k', competitor_ids: [String(doc._id)] });
  await CompetitorCandidateModel.create({ business_id: String(pods._id), name: 'Playo', key: 'playo', links: ['https://playo.co/'] });
  await CompetitorSearchModel.create({ business_id: String(pods._id), status: 'DONE', brief: 'Sports' });
  return { podsId: String(pods._id), id: String(doc._id) };
}

beforeAll(indexesReady, 60_000);
beforeEach(() => {
  for (const start of [startAnalysis, startBusinessSync, startCompetitorSync]) (start as jest.Mock).mockReset().mockResolvedValue({ finished: Promise.resolve() });
  (serperReady as jest.Mock).mockReset().mockResolvedValue(true);
  (whatsappConnected as jest.Mock).mockReset().mockResolvedValue(false);
  (openaiChat as jest.Mock).mockReset().mockResolvedValue(answered({ queries: ['one'] }));
});

describe('reading', () => {
  it('answers every page of the section within its schema', async () => {
    const { podsId, id } = await stage();
    const pages: Record<string, string> = {
      competitorDashboard: `competitorDashboard(business_id: "${podsId}", days: 7) { business { ${BUSINESS} } businesses { id name competitors own_score own_rank ranked average_score best_score best_name open_suggestions } totals { competitors sources failing_sources new_items candidates open_suggestions } ranking { ${RANKED} } dimensions { key own average best best_name } score_trend { days own best average } audience_trend { days own competitors } audience { owner name followers share_pct } source_kinds { kind count } top_items { ${ITEM} } latest_analysis { ${ANALYSIS} } }`,
      competitorsTable: `competitorsTable(query: { search: "mis" }, business_id: "${podsId}") { rows { ${COMPETITOR} } total page page_size }`,
      competitorDetail: `competitorDetail(id: "${id}") { competitor { ${COMPETITOR} } sources { ${SOURCE} } scores { business_id business_name overall rank ranked coverage_pct own_score dimensions { key score } metrics { followers } } audience_trend { days followers } }`,
      competitorItemsTable: `competitorItemsTable(business_id: "${podsId}") { rows { ${ITEM} } total page page_size }`,
      competitorComparison: `competitorComparison(business_id: "${podsId}") { business { ${BUSINESS} } weights { key weight } subjects { ${RANKED} } dimensions { key own best } analysis { ${ANALYSIS} } history { ${ANALYSIS} } }`,
      competitorAnalyses: `competitorAnalyses(business_id: "${podsId}", limit: 5) { ${ANALYSIS} }`,
      competitorSuggestionsTable: `competitorSuggestionsTable(competitor_id: "${id}") { rows { ${SUGGESTION} } total page page_size }`,
      competitorCandidatesTable: `competitorCandidatesTable(business_id: "${podsId}") { rows { id business_id name website links city why fit_score snippet status competitor_id created_at } total page page_size }`,
      competitorSearches: `competitorSearches(business_id: "${podsId}") { id business_id brief queries status found added error created_at finished_at }`,
      competitorBusinesses: `competitorBusinesses { ${BUSINESS} }`,
      competitorOwnSources: `competitorOwnSources(business_id: "${podsId}") { ${SOURCE} }`,
      competitorSettings: `competitorSettings { ${SETTINGS} }`,
      competitorWhatsappGroups: 'competitorWhatsappGroups(search: "x") { jid name members }',
      competitorOwnAccounts: 'competitorOwnAccounts { id platform name handle followers }',
    };
    expect(Object.keys(pages)).toEqual(Object.keys(competitorResolvers.Query));
    const { data, errors } = await ask(`{ ${Object.values(pages).join('\n')} }`);
    expect(errors).toEqual([]);
    expect(data).toMatchObject({
      competitorDashboard: { business: { name: 'Pods' }, totals: { competitors: 1 }, top_items: [{ text: 'Football', owner_name: 'Misfits' }] },
      competitorsTable: { total: 1, rows: [{ name: 'Misfits', context: { summary: 'They play.', offers: ['Passes'] } }] },
      competitorDetail: { competitor: { id }, sources: [{ kind: 'INSTAGRAM', checks: [{ key: 'https', passed: true }] }], scores: [{ business_name: 'Pods', rank: 1 }] },
      competitorItemsTable: { total: 1 },
      competitorComparison: { analysis: { headline: 'They post more', points: [{ title: 'Reels' }] } },
      competitorAnalyses: [{ headline: 'They post more' }],
      competitorSuggestionsTable: { rows: [{ title: 'Post reels', business_name: 'Pods', competitor_names: ['Misfits'] }] },
      competitorCandidatesTable: { rows: [{ name: 'Playo', competitor_id: null }] },
      competitorSearches: [{ brief: 'Sports', status: 'DONE' }],
      competitorBusinesses: [{ name: 'Pods' }],
      competitorOwnSources: [{ owner: 'OWN' }],
    });
    expect(ensureFirstBusiness).toHaveBeenCalledTimes(1);
  });

  it('answers rows saved with only what they must hold', async () => {
    await CompetitorModel.collection.insertOne({ name: 'Bare', business_ids: ['b1'] } as never);
    await CompetitorSuggestionModel.collection.insertOne({ business_id: 'b1', title: 'Bare', key: 'k' } as never);
    const { data, errors } = await ask(`{ competitorsTable { rows { ${COMPETITOR} } } competitorSuggestionsTable { rows { ${SUGGESTION} } } competitorDashboard { business { id } totals { competitors } } }`);
    expect(errors).toEqual([]);
    expect(data).toMatchObject({ competitorsTable: { rows: [{ name: 'Bare', status: 'ACTIVE', context: null }] }, competitorDashboard: { business: null } });
  });

  it('says who is gone', async () => {
    for (const query of [`competitorDetail(id: "${gone()}") { competitor { id } }`, `competitorComparison(business_id: "${gone()}") { business { id } }`, `competitorAnalyses(business_id: "x") { id }`, `competitorOwnSources(business_id: "${gone()}") { id }`]) {
      expect((await ask(`{ ${query} }`)).errors).toEqual([expect.objectContaining({ code: 'NOT_FOUND' })]);
    }
  });
});

describe('businesses and competitors', () => {
  it('saves a business with its weights as a list, and deletes it', async () => {
    const weights = ['REACH', 'ENGAGEMENT', 'ACTIVITY', 'GROWTH', 'CONTENT', 'WEB', 'REPUTATION', 'COMMUNITY'].map((key) => ({ key, weight: key === 'WEB' ? 40 : 0 }));
    const { data, errors } = await ask(`mutation ($input: CompetitorBusinessInput!) { saveCompetitorBusiness(input: $input) { ${BUSINESS} } }`, { input: { name: 'Pods', weights } });
    expect(errors).toEqual([]);
    expect(data).toMatchObject({ saveCompetitorBusiness: { name: 'Pods', weights } });
    const { id } = (data as unknown as { saveCompetitorBusiness: { id: string } }).saveCompetitorBusiness;
    expect((await ask(`mutation { saveCompetitorBusiness(id: "${id}", input: { name: "Pods", weights: [{ key: WEB, weight: 0 }] }) { id } }`)).errors).toEqual([expect.objectContaining({ code: 'BAD_USER_INPUT' })]);
    expect(await ask(`mutation { deleteCompetitorBusiness(id: "${id}") }`)).toMatchObject({ data: { deleteCompetitorBusiness: true }, errors: [] });
  });

  it('reads a new competitor at once when it has an account to read', async () => {
    const pods = String((await business())._id);
    const { data, errors } = await ask(`mutation ($input: CompetitorInput!) { createCompetitor(input: $input) { ${COMPETITOR} } }`, { input: { name: 'Misfits', business_ids: [pods], links: ['https://misfits.in'] } });
    expect(errors).toEqual([]);
    const { id } = (data as unknown as { createCompetitor: { id: string } }).createCompetitor;
    expect(startCompetitorSync).toHaveBeenCalledWith(id, expect.objectContaining({ kind: 'USER', id: USER, email: 'asha@duncit.com' }));
    (startCompetitorSync as jest.Mock).mockClear();
    expect((await ask(`mutation ($input: CompetitorInput!) { createCompetitor(input: $input) { id } }`, { input: { name: 'Meetup', business_ids: [pods] } })).errors).toEqual([]);
    expect(startCompetitorSync).not.toHaveBeenCalled();
  });

  it.each(['PAUSED', 'ARCHIVED'])('keeps a new one that is %s with its accounts, and reads nothing', async (status) => {
    const pods = String((await business())._id);
    const { data, errors } = await ask(`mutation ($input: CompetitorInput!) { createCompetitor(input: $input) { status source_count } }`, { input: { name: 'Misfits', business_ids: [pods], status, links: ['https://misfits.in'] } });
    expect(errors).toEqual([]);
    expect(data).toEqual({ createCompetitor: { status, source_count: 1 } });
    expect(startCompetitorSync).not.toHaveBeenCalled();
  });

  it('changes one part of a business and leaves the rest', async () => {
    const pods = await business({ name: 'Pods', description: 'Meetups', keywords: ['games'], weights: { WEB: 100 } });
    const save = (input: string) => ask(`mutation { saveCompetitorBusiness(id: "${String(pods._id)}", input: ${input}) { name description keywords weights { key weight } } }`);
    const first = await save('{ keywords: ["runs"] }');
    expect(first.errors).toEqual([]);
    expect(first.data).toMatchObject({ saveCompetitorBusiness: { name: 'Pods', description: 'Meetups', keywords: ['runs'], weights: expect.arrayContaining([{ key: 'WEB', weight: 100 }]) } });
    expect((await save('{ weights: null }')).data).toMatchObject({ saveCompetitorBusiness: { keywords: ['runs'], weights: null } });
    expect((await ask('mutation { saveCompetitorBusiness(input: { description: "No name" }) { id } }')).errors).toEqual([expect.objectContaining({ code: 'BAD_USER_INPUT', message: expect.stringMatching(/^name: /) })]);
  });

  it('changes and deletes a competitor', async () => {
    const { id } = await stage();
    expect(await ask(`mutation { updateCompetitor(id: "${id}", input: { notes: "Watch" }) { notes name } }`)).toMatchObject({ data: { updateCompetitor: { notes: 'Watch', name: 'Misfits' } }, errors: [] });
    expect(await ask(`mutation { deleteCompetitor(id: "${id}") }`)).toMatchObject({ data: { deleteCompetitor: true } });
    expect(await CompetitorModel.countDocuments()).toBe(0);
  });

  it('adds, changes and takes off an account', async () => {
    const { id } = await stage();
    const { data, errors } = await ask(`mutation { addCompetitorSource(input: { competitor_id: "${id}", link: "misfits", kind: X }) { ${SOURCE} } }`);
    expect(errors).toEqual([]);
    expect(data).toMatchObject({ addCompetitorSource: { kind: 'X', handle: 'misfits', status: 'NEW', read_by: null } });
    const source = (data as unknown as { addCompetitorSource: { id: string } }).addCompetitorSource.id;
    expect(await ask(`mutation { updateCompetitorSource(id: "${source}", input: { label: "Main", is_active: false }) { label is_active } }`)).toMatchObject({ data: { updateCompetitorSource: { label: 'Main', is_active: false } } });
    expect(await ask(`mutation { removeCompetitorSource(id: "${source}") }`)).toMatchObject({ data: { removeCompetitorSource: true } });
    expect(await CompetitorSourceModel.countDocuments({ removed_at: { $ne: null } })).toBe(1);
  });
});

describe('what a press starts', () => {
  it('is said to be under way', async () => {
    const { id, podsId } = await stage();
    const { data, errors } = await ask(`mutation { syncCompetitor(id: "${id}") { id syncing } syncCompetitorBusiness(business_id: "${podsId}") { id syncing } runCompetitorAnalysis(business_id: "${podsId}") { id comparing } }`);
    expect(errors).toEqual([]);
    expect(data).toEqual({ syncCompetitor: { id, syncing: true }, syncCompetitorBusiness: { id: podsId, syncing: true }, runCompetitorAnalysis: { id: podsId, comparing: true } });
    const actor = expect.objectContaining({ kind: 'USER', id: USER });
    expect(startCompetitorSync).toHaveBeenCalledWith(id, actor);
    expect(startBusinessSync).toHaveBeenCalledWith(podsId, actor);
    expect(startAnalysis).toHaveBeenCalledWith(podsId, actor);
  });

  it('is answered before it fails, and the failure is logged', async () => {
    const { id } = await stage();
    const logged = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    (startCompetitorSync as jest.Mock).mockImplementation(async () => ({ finished: Promise.reject(new Error('it broke')) }));
    expect((await ask(`mutation { syncCompetitor(id: "${id}") { syncing } }`)).errors).toEqual([]);
    await until(() => logged.mock.calls.length > 0);
    expect(logged).toHaveBeenCalledWith('competitors', 'sync', expect.objectContaining({ msg: 'sync failed' }));
    logged.mockRestore();
  });

  it('is refused for who is gone', async () => {
    for (const press of [`syncCompetitor(id: "${gone()}") { id }`, `syncCompetitorBusiness(business_id: "${gone()}") { id }`, `runCompetitorAnalysis(business_id: "${gone()}") { id }`, `startCompetitorSearch(business_id: "${gone()}") { id }`]) {
      expect((await ask(`mutation { ${press} }`)).errors).toEqual([expect.objectContaining({ code: 'NOT_FOUND' })]);
    }
  });

  it('is a search the page can follow, its brief cut to fit', async () => {
    const pods = String((await business())._id);
    const { data, errors } = await ask(`mutation ($brief: String) { startCompetitorSearch(business_id: "${pods}", brief: $brief) { id business_id brief status queries error } }`, { brief: `  ${'b'.repeat(600)}` });
    expect(errors).toEqual([]);
    expect(data).toMatchObject({ startCompetitorSearch: { business_id: pods, brief: 'b'.repeat(500) } });
    await until(async () => (await CompetitorSearchModel.findOne().lean())?.status === 'DONE');
    expect((await ask(`mutation { startCompetitorSearch(business_id: "${pods}") { brief } }`)).data).toMatchObject({ startCompetitorSearch: { brief: '' } });
    await until(async () => (await CompetitorSearchModel.countDocuments({ status: 'DONE' })) === 2);
  });
});

describe('suggestions and search results', () => {
  it('are written, changed and deleted', async () => {
    const { podsId } = await stage();
    const { data, errors } = await ask(`mutation { createCompetitorSuggestion(input: { business_id: "${podsId}", title: "Add prices", impact: HIGH }) { ${SUGGESTION} } }`);
    expect(errors).toEqual([]);
    const { id } = (data as unknown as { createCompetitorSuggestion: { id: string } }).createCompetitorSuggestion;
    expect(await ask(`mutation { updateCompetitorSuggestions(ids: ["${id}"], input: { status: DONE, due_at: "2026-12-20" }) { status due_at done_at } }`)).toMatchObject({ data: { updateCompetitorSuggestions: [{ status: 'DONE', due_at: '2026-12-20T00:00:00.000Z', done_at: expect.any(String) }] }, errors: [] });
    expect(await ask(`mutation { deleteCompetitorSuggestion(id: "${id}") }`)).toMatchObject({ data: { deleteCompetitorSuggestion: true } });
  });

  it('are tracked and read at once, or dismissed', async () => {
    const { podsId } = await stage();
    const found = String((await CompetitorCandidateModel.findOne())?._id);
    const { data, errors } = await ask(`mutation { addCompetitorCandidate(id: "${found}") { ${COMPETITOR} } }`);
    expect(errors).toEqual([]);
    expect(data).toMatchObject({ addCompetitorCandidate: { name: 'Playo', origin: 'FOUND', source_count: 1 } });
    expect(startCompetitorSync).toHaveBeenCalledTimes(1);
    const plain = await CompetitorCandidateModel.create({ business_id: podsId, name: 'Without links', key: 'x' });
    expect((await ask(`mutation { addCompetitorCandidate(id: "${String(plain._id)}") { id } }`)).errors).toEqual([]);
    expect(startCompetitorSync).toHaveBeenCalledTimes(1);
    const other = await CompetitorCandidateModel.create({ business_id: podsId, name: 'Other', key: 'y' });
    expect(await ask(`mutation { dismissCompetitorCandidates(ids: ["${String(other._id)}"]) }`)).toMatchObject({ data: { dismissCompetitorCandidates: 1 } });
  });
});

describe('the settings', () => {
  const save = (input: Record<string, unknown>) => ask(`mutation ($input: CompetitorSettingsInput!) { updateCompetitorSettings(input: $input) { ${SETTINGS} } }`, { input });

  it('say what is ready', async () => {
    await IntelDocumentModel.create({ key: 'k1', source: 'COMPETITORS', connector_id: 'marketing-competitors', external_id: 'competitor:1', scope: 'SHARED', title: 'x', status: 'INDEXED' });
    await SocialAccountModel.create({ provider: 'YOUTUBE', platform: 'YOUTUBE', external_id: 'UC1', status: 'CONNECTED' });
    await SocialAccountModel.create({ provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: 'ig1', status: 'CONNECTED' });
    (whatsappConnected as jest.Mock).mockResolvedValue(true);
    expect((await ask(`{ competitorSettings { ${SETTINGS} } }`)).data).toMatchObject({ competitorSettings: { search_ready: true, instagram_ready: true, youtube_ready: true, whatsapp_ready: true, intel_documents: 1 } });
  });

  it('say what is not, and WhatsApp failing is not an error here', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    (serperReady as jest.Mock).mockResolvedValue(false);
    (whatsappConnected as jest.Mock).mockRejectedValue(new Error('gateway down'));
    const { data, errors } = await ask(`{ competitorSettings { ${SETTINGS} } }`);
    expect(errors).toEqual([]);
    expect(data).toMatchObject({ competitorSettings: { search_ready: false, instagram_ready: false, youtube_ready: false, whatsapp_ready: false, intel_documents: 0 } });
    expect(warn).toHaveBeenCalledWith('competitors', 'whatsappReady', expect.anything());
  });

  it('are saved part by part, and refused outside their limits', async () => {
    expect(await save({ sync_every_hours: 48 })).toMatchObject({ data: { updateCompetitorSettings: { sync_every_hours: 48, sync_enabled: true } }, errors: [] });
    expect((await save({ sync_every_hours: 1 })).errors).toEqual([expect.objectContaining({ code: 'BAD_USER_INPUT' })]);
    const zero = ['REACH', 'ENGAGEMENT', 'ACTIVITY', 'GROWTH', 'CONTENT', 'WEB', 'REPUTATION', 'COMMUNITY'].map((key) => ({ key, weight: 0 }));
    expect((await save({ weights: zero })).errors).toEqual([expect.objectContaining({ code: 'BAD_USER_INPUT' })]);
    expect(await save({ weights: zero.map((row) => ({ ...row, weight: 5 })) })).toMatchObject({ errors: [] });
  });

  it('tell Intel only when its switch moves', async () => {
    await save({ sync_every_hours: 48 });
    await save({ intel_index: true });
    expect(indexEverything).not.toHaveBeenCalled();
    expect(unindexEverything).not.toHaveBeenCalled();
    await save({ intel_index: false });
    expect(unindexEverything).toHaveBeenCalledTimes(1);
    expect(indexEverything).not.toHaveBeenCalled();
    await save({ intel_index: true });
    expect(indexEverything).toHaveBeenCalledTimes(1);
  });
});
