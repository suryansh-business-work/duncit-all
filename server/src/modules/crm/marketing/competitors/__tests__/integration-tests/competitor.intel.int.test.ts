jest.mock('@modules/ai/intel/index/qdrant.client', () => {
  const actual = jest.requireActual('@modules/ai/intel/index/qdrant.client');
  return { ...actual, qdrant: { ready: jest.fn(), info: jest.fn(), create: jest.fn(), drop: jest.fn(), upsert: jest.fn(), deleteByFilter: jest.fn(), hybrid: jest.fn() } };
});
jest.mock('@services/openai/openai.embeddings', () => ({ ...jest.requireActual('@services/openai/openai.embeddings'), openaiEmbed: jest.fn() }));

import { openaiEmbed } from '@services/openai/openai.embeddings';
import { logs } from '@observability/log';
import { IntelDocumentModel } from '@modules/ai/intel/index/intelDocument.model';
import { qdrant } from '@modules/ai/intel/index/qdrant.client';
import { rebuildSharedIndexes } from '@modules/ai/intel/index/intel.shared';
import { intelSettingsService } from '@modules/ai/intel/settings/intelSettings.service';
import { indexBusiness, indexCompetitor, indexEverything, ownKnowledge, unindexBusiness, unindexCompetitor, unindexEverything } from '../../competitor.intel';
import { CompetitorModel } from '../../competitor.model';
import { CompetitorAnalysisModel, CompetitorScoreModel, CompetitorSuggestionModel } from '../../competitor.results.model';
import { saveCompetitorSettings } from '../../competitor.settings';
import { business, competitor, daysBefore, gone, indexesReady, item, readSourceDoc, until, USER } from '../fixtures';

/** Competitors and Duncit Intel: what is indexed, what is taken out, and Intel being down never being ours to fix. */

const index = qdrant as unknown as Record<'ready' | 'info' | 'create' | 'drop' | 'upsert' | 'deleteByFilter' | 'hybrid', jest.Mock>;
const embed = openaiEmbed as jest.Mock;
const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);

const keyOf = (kind: 'competitor' | 'business', id: unknown) => `COMPETITORS:marketing-competitors:${kind}:${String(id)}`;
const documents = async () => (await IntelDocumentModel.find().sort({ key: 1 }).lean()).map(({ key, status }) => [key, status]);
/** The words of everything put into the index. */
const indexedText = (): string => index.upsert.mock.calls.flatMap(([, points]) => points.map((point: { payload: { text: string } }) => point.payload.text)).join('\n');

async function misfits(over: Record<string, unknown> = {}) {
  const pods = await business({ name: 'Pods', description: 'Small meetups', keywords: ['games'] });
  const doc = await competitor([pods], { name: 'Misfits', description: 'Sports first', context: { summary: 'They run sports meetups.', pricing: 'Rs 199' }, ...over });
  return { pods, podsId: String(pods._id), doc, id: String(doc._id) };
}

beforeAll(indexesReady, 60_000);
beforeEach(() => {
  intelSettingsService.resetCache();
  for (const mock of Object.values(index)) mock.mockReset();
  index.ready.mockResolvedValue(true);
  index.info.mockResolvedValue({});
  index.upsert.mockResolvedValue(undefined);
  index.deleteByFilter.mockResolvedValue(undefined);
  index.hybrid.mockResolvedValue([]);
  embed.mockReset().mockImplementation(async ({ inputs }: { inputs: string[] }) => ({ ok: true, vectors: inputs.map(() => [0.1, 0.2]) }));
});

describe('a competitor in Intel', () => {
  it('is what is known about it, in the index everybody at Duncit may search', async () => {
    const { id, podsId } = await misfits();
    await readSourceDoc('COMPETITOR', id, { followers: 52_000 }, { handle: 'misfits' });
    await item('COMPETITOR', id, { text: 'Football tonight', published_at: daysBefore(1) });
    await CompetitorScoreModel.create({ business_id: podsId, owner: 'COMPETITOR', owner_id: id, day: '2026-11-30', overall: 1 });
    await CompetitorScoreModel.create({ business_id: podsId, owner: 'COMPETITOR', owner_id: id, day: '2026-12-01', overall: 71, rank: 2, coverage_pct: 60, dimensions: [{ key: 'REACH', score: 80 }, { key: 'WEB', score: null }] });
    await indexCompetitor(id);
    const doc = await IntelDocumentModel.findOne().lean();
    expect(doc).toMatchObject({ key: keyOf('competitor', id), source: 'COMPETITORS', connector_id: 'marketing-competitors', scope: 'SHARED', title: 'Competitor: Misfits', visibility: 'TEAM', status: 'INDEXED' });
    expect(doc?.url).toMatch(new RegExp(`/competitors/all/${id}$`));
    expect(index.upsert.mock.calls[0][0]).toBe('intel_shared');
    const text = indexedText();
    for (const said of ['Misfits is a competitor Duncit tracks.', 'Sports first', 'Summary: They run sports meetups.', 'Pods: Score 71/100 (rank 2, 60% measured): reach 80', 'INSTAGRAM misfits · followers=52000', 'Football tonight']) expect(text).toContain(said);
    expect(text).not.toContain('web null');
  });

  it('says it was not measured yet when it has no score', async () => {
    const { id, podsId } = await misfits();
    await indexCompetitor(id);
    expect(indexedText()).toContain('Pods: Score: not measured yet');
    await CompetitorScoreModel.create({ business_id: podsId, owner: 'COMPETITOR', owner_id: id, day: '2026-12-01', overall: null });
    await CompetitorModel.updateOne({ _id: id }, { $set: { description: 'Changed' } });
    index.upsert.mockClear();
    await indexCompetitor(id);
    expect(indexedText()).toContain('Pods: Score: not measured yet');
    await CompetitorScoreModel.updateOne({ owner_id: id }, { $set: { overall: 40, rank: null } });
    index.upsert.mockClear();
    await indexCompetitor(id);
    expect(indexedText()).toContain('Score 40/100 (rank -, 0% measured)');
  });

  it('is not paid for again while nothing about it changed', async () => {
    const { id } = await misfits();
    await indexCompetitor(id);
    await indexCompetitor(id);
    expect(embed).toHaveBeenCalledTimes(1);
  });

  it('is taken out when it is archived or gone', async () => {
    const { id } = await misfits();
    await indexCompetitor(id);
    await CompetitorModel.updateOne({ _id: id }, { $set: { status: 'ARCHIVED' } });
    await indexCompetitor(id);
    expect(await documents()).toEqual([[keyOf('competitor', id), 'DELETED']]);
    expect(index.deleteByFilter).toHaveBeenLastCalledWith('intel_shared', { must: [{ key: 'document_key', match: { value: keyOf('competitor', id) } }] });
    await indexCompetitor(gone());
    expect(await documents()).toHaveLength(1);
  });
});

describe('a business in Intel', () => {
  it('is its ranking, its latest comparison and its open suggestions', async () => {
    const { podsId, id } = await misfits();
    await CompetitorScoreModel.create({ business_id: podsId, owner: 'OWN', owner_id: podsId, name: 'Pods', day: '2026-12-01', overall: 40, rank: 2, coverage_pct: 50 });
    await CompetitorScoreModel.create({ business_id: podsId, owner: 'COMPETITOR', owner_id: id, name: 'Misfits', day: '2026-12-01', overall: 70, rank: 1, coverage_pct: 80 });
    await CompetitorScoreModel.create({ business_id: podsId, owner: 'COMPETITOR', owner_id: 'old', name: 'Yesterday’s', day: '2026-11-30', overall: 99, rank: 1 });
    await CompetitorAnalysisModel.create({ business_id: podsId, headline: 'They post more', summary: 'Misfits leads.', points: [{ title: 'Reels', competitors_do: 'Daily.', we_do: 'Weekly.', gap: 'Reach.', recommendation: 'Post reels' }] });
    const idea = { business_id: podsId, area: 'CONTENT', impact: 'HIGH', detail: 'Three a week' };
    await CompetitorSuggestionModel.create({ ...idea, title: 'Post reels', key: 'a', status: 'PLANNED' });
    await CompetitorSuggestionModel.create({ ...idea, title: 'Dismissed idea', key: 'b', status: 'DISMISSED' });
    await indexBusiness(podsId);
    expect(await IntelDocumentModel.findOne().lean()).toMatchObject({ key: keyOf('business', podsId), title: 'Competitors vs Duncit: Pods', url: expect.stringContaining(`/competitors/analysis?business=${podsId}`) });
    const text = indexedText();
    for (const said of ['How Duncit\'s Pods business compares', 'Small meetups', 'Ranking on 2026-12-01:\nMisfits: Score 70/100', 'Duncit (Pods): Score 40/100', 'They post more\nMisfits leads.', '- Reels. Competitors: Daily. Duncit: Weekly. Gap: Reach. Do: Post reels', '- [PLANNED] Post reels (CONTENT, impact HIGH): Three a week']) expect(text).toContain(said);
    expect(text).not.toContain('Yesterday’s');
    expect(text).not.toContain('Dismissed idea');
  });

  it('is indexed before it has any of them, and not when it is gone', async () => {
    const { podsId } = await misfits();
    await indexBusiness(podsId);
    expect(indexedText()).not.toContain('Ranking on');
    expect(indexedText()).not.toContain('Open suggestions');
    await indexBusiness(gone());
    expect(await documents()).toEqual([[keyOf('business', podsId), 'INDEXED']]);
  });
});

describe('everything at once', () => {
  it('is indexed again, without the archived, when Intel is rebuilt', async () => {
    const { pods, podsId, id } = await misfits();
    const old = await competitor([pods], { status: 'ARCHIVED' });
    expect(await indexEverything()).toBe(2);
    expect(await documents()).toEqual([
      [keyOf('business', podsId), 'INDEXED'],
      [keyOf('competitor', id), 'INDEXED'],
    ]);
    await IntelDocumentModel.updateMany({}, { $set: { status: 'DELETED', content_hash: '' } });
    expect(rebuildSharedIndexes()).toBeGreaterThanOrEqual(1);
    await until(async () => (await IntelDocumentModel.countDocuments({ status: 'INDEXED' })) === 2);
    expect((await documents()).map(([key]) => key)).not.toContain(keyOf('competitor', old._id));
  });

  it('is taken out when the switch goes off', async () => {
    const { podsId, id } = await misfits();
    await indexEverything();
    await unindexEverything();
    expect(await documents()).toEqual([
      [keyOf('business', podsId), 'DELETED'],
      [keyOf('competitor', id), 'DELETED'],
    ]);
  });
});

describe('when it must not or cannot', () => {
  it('indexes nothing while the switch is off', async () => {
    const { id, podsId } = await misfits();
    await saveCompetitorSettings({ intel_index: false }, USER);
    await indexCompetitor(id);
    await indexBusiness(podsId);
    expect(await IntelDocumentModel.countDocuments()).toBe(0);
    expect(embed).not.toHaveBeenCalled();
    expect(index.ready).not.toHaveBeenCalled();
  });

  it('indexes nothing while Qdrant is down, and fails nobody', async () => {
    const { id } = await misfits();
    index.ready.mockResolvedValue(false);
    await indexCompetitor(id);
    expect(await IntelDocumentModel.countDocuments()).toBe(0);
    index.ready.mockRejectedValue(new Error('refused'));
    await indexCompetitor(id);
    expect(warn).toHaveBeenCalledWith('competitors', 'intel.index', expect.objectContaining({ competitor_id: id }));
  });

  it('logs a business it could not index', async () => {
    const { podsId } = await misfits();
    index.ready.mockRejectedValue(new Error('refused'));
    await indexBusiness(podsId);
    expect(warn).toHaveBeenCalledWith('competitors', 'intel.indexBusiness', expect.objectContaining({ business_id: podsId }));
  });

  it('logs what it could not take out, and goes on', async () => {
    const find = jest.spyOn(IntelDocumentModel, 'findOne').mockReturnValue({ lean: () => Promise.reject(new Error('refused')) } as never);
    await unindexCompetitor('c1');
    await unindexBusiness('b1');
    find.mockRestore();
    expect(warn.mock.calls.filter(([, operation]) => operation === 'intel.unindex').map(([, , detail]) => (detail as { external_id: string }).external_id)).toEqual(['competitor:c1', 'business:b1']);
  });
});

describe('what our own files say', () => {
  const hit = (title: string, text: string, chunk = 0) => ({ id: title, score: 1, payload: { document_key: title, chunk, title, text, source: 'MEDIA', environment: 'SHARED' } });

  it('is read from files everybody may read, by what the business is', async () => {
    const { pods } = await misfits();
    index.hybrid.mockResolvedValue([hit('Plan.pdf', 'We grow by hosts.'), hit('Deck.pdf', 'Pods first.')]);
    expect(await ownKnowledge(pods)).toBe('Plan.pdf: We grow by hosts.\n\nDeck.pdf: Pods first.');
    expect(embed.mock.calls[0][0].inputs).toEqual(['Pods Small meetups games']);
    const [collection, , , filter, limit] = index.hybrid.mock.calls[0];
    expect([collection, limit]).toEqual(['intel_shared', 6]);
    expect(JSON.stringify(filter)).toContain('"MEDIA"');
    expect(JSON.stringify(filter)).not.toContain('ADMINS');
  });

  it('is cut to fit', async () => {
    const { pods } = await misfits();
    index.hybrid.mockResolvedValue([hit('Long.pdf', 'x'.repeat(9000))]);
    expect(await ownKnowledge(pods)).toHaveLength(4000);
  });

  it('is nothing when the setting is off, Intel has nothing, is down, or breaks', async () => {
    const { pods } = await misfits();
    expect(await ownKnowledge(pods)).toBe('');
    index.ready.mockResolvedValue(false);
    expect(await ownKnowledge(pods)).toBe('');
    index.ready.mockRejectedValue(new Error('refused'));
    expect(await ownKnowledge(pods)).toBe('');
    expect(warn).toHaveBeenCalledWith('competitors', 'intel.ownKnowledge', expect.anything());
    index.ready.mockResolvedValue(true);
    index.hybrid.mockResolvedValue([hit('Plan.pdf', 'We grow by hosts.')]);
    await saveCompetitorSettings({ intel_own_knowledge: false }, USER);
    embed.mockClear();
    expect(await ownKnowledge(pods)).toBe('');
    expect(embed).not.toHaveBeenCalled();
  });
});
