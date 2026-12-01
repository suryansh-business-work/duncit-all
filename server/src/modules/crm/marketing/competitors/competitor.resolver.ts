import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { IntelDocumentModel } from '@modules/ai/intel/index/intelDocument.model';
import { logs } from '@observability/log';
import type { TableQueryInput } from '@utils/table-query';
import { discoveryReady } from '../igLeads/igLead.discovery';
import { serperReady } from '../igLeads/igLead.serper';
import { userActor } from '../runs/marketingRun.service';
import { SocialAccountModel } from '../social/social.model';
import { competitorAnalyses, competitorComparison, competitorDashboard, competitorDetail } from './competitor.dashboard';
import { startSearch } from './competitor.discovery';
import { ensureFirstBusiness } from './competitor.first';
import { indexEverything, unindexEverything } from './competitor.intel';
import { inBackground, startAnalysis, startBusinessSync, startCompetitorSync } from './competitor.jobs';
import { competitorService } from './competitor.service';
import { loadCompetitorSettings, saveCompetitorSettings, type CompetitorSettings } from './competitor.settings';
import { candidateService, suggestionService } from './competitor.suggestions';
import { LIMITS, type Dimension, type DimensionWeights } from './competitor.types';
import { businessView, competitorView, weightList } from './competitor.view';
import { whatsappConnected } from './competitor.whatsapp';

/** Everyone with a seat in the Marketing console reads, adds and works the list. */
const TEAM = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER', 'MARKETING_EDITOR'];
/** What spends AI or search credits, deletes, or changes how everyone is scored is a manager's. */
const MANAGERS = ['SUPER_ADMIN', 'CITY_ADMIN', 'MARKETING_MANAGER'];

type Ctx = GraphQLContext;
type WeightRow = { key: Dimension; weight: number };

const toWeights = (rows: readonly WeightRow[]): DimensionWeights => Object.fromEntries(rows.map(({ key, weight }) => [key, weight])) as DimensionWeights;

/** Weights travel as a list; the rest of an input goes through as it is. */
function withWeights(input: Record<string, unknown>): Record<string, unknown> {
  return Array.isArray(input.weights) ? { ...input, weights: toWeights(input.weights as WeightRow[]) } : input;
}

async function whatsappReady(): Promise<boolean> {
  try {
    return await whatsappConnected();
  } catch (error) {
    logs.server.warn('competitors', 'whatsappReady', { error });
    return false;
  }
}

/** The settings, plus what the page needs to say before anyone presses a button. */
async function settingsView(settings: CompetitorSettings) {
  const [search_ready, instagram_ready, youtube, whatsapp_ready, intel_documents] = await Promise.all([
    serperReady(),
    discoveryReady(),
    SocialAccountModel.exists({ platform: 'YOUTUBE', status: 'CONNECTED' }),
    whatsappReady(),
    IntelDocumentModel.countDocuments({ source: 'COMPETITORS', status: 'INDEXED' }),
  ]);
  return { ...settings, weights: weightList(settings.weights), search_ready, instagram_ready, youtube_ready: youtube !== null, whatsapp_ready, intel_documents };
}

/** Intel gets everything when the switch goes on, and loses it when it goes off. */
function followIntelSwitch(before: boolean, after: boolean): void {
  if (before === after) return;
  inBackground(after ? indexEverything() : unindexEverything(), 'intel');
}

export const competitorResolvers = {
  Query: {
    competitorDashboard: (_p: unknown, args: { business_id?: string | null; days?: number | null }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return competitorDashboard(args.business_id, args.days);
    },
    competitorsTable: (_p: unknown, args: { query?: TableQueryInput | null; business_id?: string | null }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return competitorService.table(args.query, args.business_id);
    },
    competitorDetail: async (_p: unknown, args: { id: string; days?: number | null }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      const doc = await competitorService.competitor(args.id);
      const [detail, sources] = await Promise.all([competitorDetail(doc, args.days), competitorService.sources('COMPETITOR', args.id)]);
      return { ...detail, sources };
    },
    competitorItemsTable: (_p: unknown, args: { query?: TableQueryInput | null; competitor_id?: string | null; business_id?: string | null }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return competitorService.items(args.query, args);
    },
    competitorComparison: async (_p: unknown, args: { business_id: string }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return competitorComparison(await competitorService.business(args.business_id));
    },
    competitorAnalyses: async (_p: unknown, args: { business_id: string; limit?: number | null }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      await competitorService.business(args.business_id);
      return competitorAnalyses(args.business_id, args.limit);
    },
    competitorSuggestionsTable: (_p: unknown, args: { query?: TableQueryInput | null; business_id?: string | null; competitor_id?: string | null }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return suggestionService.table(args.query, args);
    },
    competitorCandidatesTable: (_p: unknown, args: { query?: TableQueryInput | null; business_id?: string | null }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return candidateService.table(args.query, args.business_id);
    },
    competitorSearches: (_p: unknown, args: { business_id?: string | null }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return candidateService.searches(args.business_id);
    },
    competitorBusinesses: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      await ensureFirstBusiness();
      return competitorService.businesses();
    },
    competitorOwnSources: async (_p: unknown, args: { business_id: string }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      await competitorService.business(args.business_id);
      return competitorService.sources('OWN', args.business_id);
    },
    competitorSettings: async (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return settingsView(await loadCompetitorSettings());
    },
    competitorWhatsappGroups: (_p: unknown, args: { search?: string | null }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return competitorService.whatsappGroups(args.search);
    },
    competitorOwnAccounts: (_p: unknown, _a: unknown, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return competitorService.ownAccounts();
    },
  },
  Mutation: {
    saveCompetitorBusiness: (_p: unknown, args: { id?: string | null; input: Record<string, unknown> }, ctx: Ctx) => {
      const user = requireRole(ctx, MANAGERS);
      return competitorService.saveBusiness(args.id, withWeights(args.input), user.id);
    },
    deleteCompetitorBusiness: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, MANAGERS);
      return competitorService.removeBusiness(args.id);
    },
    createCompetitor: async (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, TEAM);
      const created = await competitorService.create(args.input, user.id);
      // Read at once, so the first look at it is not an empty page.
      if (created.status === 'ACTIVE' && created.source_count > 0) inBackground((await startCompetitorSync(created.id, await userActor(user))).finished, 'sync');
      return created;
    },
    updateCompetitor: (_p: unknown, args: { id: string; input: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, TEAM);
      return competitorService.update(args.id, args.input, user.id);
    },
    deleteCompetitor: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, MANAGERS);
      return competitorService.remove(args.id);
    },
    addCompetitorSource: (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, TEAM);
      return competitorService.addSource(args.input, user.id);
    },
    updateCompetitorSource: (_p: unknown, args: { id: string; input: { label?: string | null; is_active?: boolean | null } }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return competitorService.updateSource(args.id, args.input);
    },
    removeCompetitorSource: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, TEAM);
      return competitorService.removeSource(args.id);
    },
    syncCompetitor: async (_p: unknown, args: { id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, TEAM);
      const doc = await competitorService.competitor(args.id);
      inBackground((await startCompetitorSync(args.id, await userActor(user))).finished, 'sync');
      return { ...competitorView(doc), syncing: true };
    },
    syncCompetitorBusiness: async (_p: unknown, args: { business_id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, TEAM);
      const doc = await competitorService.business(args.business_id);
      inBackground((await startBusinessSync(args.business_id, await userActor(user))).finished, 'sync');
      return { ...businessView(doc), syncing: true };
    },
    runCompetitorAnalysis: async (_p: unknown, args: { business_id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, MANAGERS);
      const doc = await competitorService.business(args.business_id);
      inBackground((await startAnalysis(args.business_id, await userActor(user))).finished, 'analysis');
      return { ...businessView(doc), comparing: true };
    },
    startCompetitorSearch: async (_p: unknown, args: { business_id: string; brief?: string | null }, ctx: Ctx) => {
      const user = requireRole(ctx, MANAGERS);
      await competitorService.business(args.business_id);
      const { id, finished } = await startSearch(args.business_id, (args.brief ?? '').trim().slice(0, LIMITS.brief), await userActor(user));
      inBackground(finished, 'discover');
      const searches = await candidateService.searches(args.business_id);
      return searches.find((search) => search.id === id);
    },
    addCompetitorCandidate: async (_p: unknown, args: { id: string }, ctx: Ctx) => {
      const user = requireRole(ctx, TEAM);
      const created = await candidateService.add(args.id, user.id);
      if (created.source_count > 0) inBackground((await startCompetitorSync(created.id, await userActor(user))).finished, 'sync');
      return created;
    },
    dismissCompetitorCandidates: (_p: unknown, args: { ids: string[] }, ctx: Ctx) => {
      const user = requireRole(ctx, TEAM);
      return candidateService.dismiss(args.ids, user.id);
    },
    createCompetitorSuggestion: (_p: unknown, args: { input: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, TEAM);
      return suggestionService.create(args.input, user.id);
    },
    updateCompetitorSuggestions: (_p: unknown, args: { ids: string[]; input: unknown }, ctx: Ctx) => {
      const user = requireRole(ctx, TEAM);
      return suggestionService.update(args.ids, args.input, user.id);
    },
    deleteCompetitorSuggestion: (_p: unknown, args: { id: string }, ctx: Ctx) => {
      requireRole(ctx, MANAGERS);
      return suggestionService.remove(args.id);
    },
    updateCompetitorSettings: async (_p: unknown, args: { input: Record<string, unknown> }, ctx: Ctx) => {
      const user = requireRole(ctx, MANAGERS);
      const before = await loadCompetitorSettings();
      const after = await saveCompetitorSettings(withWeights(args.input), user.id);
      followIntelSwitch(before.intel_index, after.intel_index);
      return settingsView(after);
    },
  },
};
