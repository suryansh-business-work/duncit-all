import { getUrlConfigs } from '@config/url-configs';
import { inSequence } from '@utils/in-sequence';
import { joinUrl } from '@utils/url';
import { logs } from '@observability/log';
import { registerSharedIndex } from '@modules/ai/intel/index/intel.shared';
import { documentKey, ensureCollections, indexDocument, removeDocument, type IndexOutcome } from '@modules/ai/intel/index/intel.indexer';
import { hybridSearch } from '@modules/ai/intel/index/intel.search';
import { intelSettingsService } from '@modules/ai/intel/settings/intelSettings.service';
import { contextText, itemLine, itemsOf, sourcesText } from './competitor.context';
import { CompetitorBusinessModel, CompetitorModel, type CompetitorBusinessDoc, type CompetitorDoc } from './competitor.model';
import { CompetitorAnalysisModel, CompetitorScoreModel, CompetitorSuggestionModel, type CompetitorAnalysisDoc, type CompetitorScoreDoc, type CompetitorSuggestionDoc } from './competitor.results.model';
import { loadCompetitorSettings } from './competitor.settings';
import type { SourceOwner } from './competitor.types';

/**
 * Competitors and Duncit Intel, both ways: what is known about each competitor
 * and each business's latest comparison is indexed for Intel to answer from
 * (source COMPETITORS, under Intel's own access policy), and a comparison may
 * read what Intel's shared files say about our own business. Intel being down
 * never stops a sync: the next one indexes again.
 */
const SOURCE = 'COMPETITORS';
const CONNECTOR = 'marketing-competitors';
const ITEMS_INDEXED = 40;
const OWN_PASSAGES = 6;
const OWN_LIMIT = 4000;

const keyOf = (externalId: string): string => documentKey({ source: SOURCE, connector_id: CONNECTOR, external_id: externalId });
const competitorDocId = (id: string): string => `competitor:${id}`;
const businessDocId = (id: string): string => `business:${id}`;

async function pageUrl(path: string): Promise<string> {
  const { marketingUrl } = await getUrlConfigs();
  return joinUrl(marketingUrl, path);
}

async function index(externalId: string, title: string, path: string, body: string): Promise<IndexOutcome | 'SKIPPED'> {
  const [own, settings] = await Promise.all([loadCompetitorSettings(), intelSettingsService.get()]);
  if (!own.intel_index || !(await ensureCollections(settings))) return 'SKIPPED';
  return indexDocument(
    { source: SOURCE, connector_id: CONNECTOR, external_id: externalId, scope: 'SHARED', title, url: await pageUrl(path), text: body, visibility: 'TEAM', updated_at: new Date() },
    settings
  );
}

const scoreLine = (score: CompetitorScoreDoc | null | undefined): string => {
  if (!score || score.overall === null || score.overall === undefined) return 'Score: not measured yet';
  const parts = (score.dimensions ?? []).filter((dimension) => dimension.score !== null).map((dimension) => `${dimension.key.toLowerCase()} ${dimension.score}`);
  return `Score ${score.overall}/100 (rank ${score.rank ?? '-'}, ${score.coverage_pct}% measured): ${parts.join(', ')}`;
};

const latestScore = (businessId: string, owner: SourceOwner, ownerId: string) =>
  CompetitorScoreModel.findOne({ business_id: businessId, owner, owner_id: ownerId }).sort({ day: -1 }).lean<CompetitorScoreDoc>();

async function competitorBody(competitor: CompetitorDoc): Promise<string> {
  const id = String(competitor._id);
  const businesses = await CompetitorBusinessModel.find({ _id: { $in: competitor.business_ids ?? [] } }).select('name').lean();
  const scores = await Promise.all(businesses.map(async ({ _id, name }) => `${name}: ${scoreLine(await latestScore(String(_id), 'COMPETITOR', id))}`));
  const [sources, items] = await Promise.all([sourcesText('COMPETITOR', id), itemsOf('COMPETITOR', id, ITEMS_INDEXED)]);
  return [
    `${competitor.name} is a competitor Duncit tracks.`,
    competitor.description,
    contextText(competitor.context),
    scores.join('\n'),
    `Accounts and places:\n${sources}`,
    `Recent posts and pages:\n${items.map((item) => itemLine(item)).join('\n')}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function indexCompetitor(competitorId: string): Promise<void> {
  try {
    const competitor = await CompetitorModel.findById(competitorId).lean<CompetitorDoc>();
    if (!competitor || competitor.status === 'ARCHIVED') {
      await unindexCompetitor(competitorId);
      return;
    }
    await index(competitorDocId(competitorId), `Competitor: ${competitor.name}`, `/competitors/all/${competitorId}`, await competitorBody(competitor));
  } catch (error) {
    logs.server.warn('competitors', 'intel.index', { error, competitor_id: competitorId });
  }
}

const suggestionLine = (suggestion: CompetitorSuggestionDoc): string => `- [${suggestion.status}] ${suggestion.title} (${suggestion.area}, impact ${suggestion.impact}): ${suggestion.detail}`;

async function businessBody(business: CompetitorBusinessDoc): Promise<string> {
  const id = String(business._id);
  const [analysis, scores, suggestions] = await Promise.all([
    CompetitorAnalysisModel.findOne({ business_id: id }).sort({ created_at: -1 }).lean<CompetitorAnalysisDoc>(),
    CompetitorScoreModel.find({ business_id: id }).sort({ day: -1, rank: 1 }).limit(40).lean<CompetitorScoreDoc[]>(),
    CompetitorSuggestionModel.find({ business_id: id, status: { $in: ['NEW', 'PLANNED', 'IN_PROGRESS'] } }).sort({ impact_rank: -1, created_at: -1 }).limit(30).lean<CompetitorSuggestionDoc[]>(),
  ]);
  const today = scores[0]?.day;
  const nameOf = (score: CompetitorScoreDoc): string => (score.owner === 'OWN' ? `Duncit (${business.name})` : score.name);
  const ranking = scores.filter((score) => score.day === today).map((score) => `${nameOf(score)}: ${scoreLine(score)}`);
  const points = (analysis?.points ?? []).map((point) => `- ${point.title}. Competitors: ${point.competitors_do} Duncit: ${point.we_do} Gap: ${point.gap} Do: ${point.recommendation}`);
  return [
    `How Duncit's ${business.name} business compares with its competitors.`,
    business.description,
    ranking.length > 0 ? `Ranking on ${today}:\n${ranking.join('\n')}` : '',
    analysis ? `${analysis.headline}\n${analysis.summary}` : '',
    points.join('\n'),
    suggestions.length > 0 ? `Open suggestions:\n${suggestions.map(suggestionLine).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function indexBusiness(businessId: string): Promise<void> {
  try {
    const business = await CompetitorBusinessModel.findById(businessId).lean<CompetitorBusinessDoc>();
    if (!business) return;
    await index(businessDocId(businessId), `Competitors vs Duncit: ${business.name}`, `/competitors/analysis?business=${businessId}`, await businessBody(business));
  } catch (error) {
    logs.server.warn('competitors', 'intel.indexBusiness', { error, business_id: businessId });
  }
}

const drop = (externalId: string) =>
  removeDocument(keyOf(externalId)).catch((error: unknown) => logs.server.warn('competitors', 'intel.unindex', { error, external_id: externalId }));

export const unindexCompetitor = (competitorId: string) => drop(competitorDocId(competitorId));
export const unindexBusiness = (businessId: string) => drop(businessDocId(businessId));

/** Everything again: after Intel's index is rebuilt, or when the setting is switched on. */
export async function indexEverything(): Promise<number> {
  const [competitors, businesses] = await Promise.all([
    CompetitorModel.find({ status: { $ne: 'ARCHIVED' } }).select('_id').lean(),
    CompetitorBusinessModel.find().select('_id').lean(),
  ]);
  await inSequence(competitors, ({ _id }) => indexCompetitor(String(_id)));
  await inSequence(businesses, ({ _id }) => indexBusiness(String(_id)));
  return competitors.length + businesses.length;
}

/** Everything out again, when the setting is switched off. */
export async function unindexEverything(): Promise<void> {
  const [competitors, businesses] = await Promise.all([CompetitorModel.find().select('_id').lean(), CompetitorBusinessModel.find().select('_id').lean()]);
  await inSequence(competitors, ({ _id }) => unindexCompetitor(String(_id)));
  await inSequence(businesses, ({ _id }) => unindexBusiness(String(_id)));
}

registerSharedIndex(indexEverything);

/**
 * What Intel's shared files say about one of our own businesses. Only documents
 * every employee may read are searched: a comparison is seen by the whole
 * marketing team. '' when the setting is off, or Intel has nothing or is down.
 */
export async function ownKnowledge(business: Pick<CompetitorBusinessDoc, 'name' | 'description' | 'keywords'>): Promise<string> {
  const own = await loadCompetitorSettings();
  if (!own.intel_own_knowledge) return '';
  try {
    const settings = await intelSettingsService.get();
    const query = [business.name, business.description, (business.keywords ?? []).join(' ')].filter(Boolean).join(' ').slice(0, 800);
    const found = await hybridSearch({ query, scopes: ['SHARED'], sources: ['MEDIA'], userId: '', level: 'EMPLOYEE', topK: OWN_PASSAGES, settings });
    if (!found.ok) return '';
    return found.hits.map((hit) => `${hit.title}: ${hit.text}`).join('\n\n').slice(0, OWN_LIMIT);
  } catch (error) {
    logs.server.warn('competitors', 'intel.ownKnowledge', { error });
    return '';
  }
}
