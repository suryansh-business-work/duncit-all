import type { GraphQLContext } from '@context';
import type { TableQueryInput } from '@utils/table-query';
import type { CandidateInput } from '@modules/crm/leadResearch/leadResearch.candidate';
import { gateResolvers } from '@modules/platform/settings/featureFlag.gate';
import { strategicReader, strategicWriter } from './strategic.access';
import { STRATEGIC_FLAG, type CompatibilityWeights, type StrategicType } from './strategic.constants';
import { exportNetwork, type ExportFormat } from './strategic.export';
import { seenEntity, strategicService } from './strategic.service';
import { shortlistService, type ShortlistInput } from './strategic.shortlist';
import { anchorsTable, mapNetwork, resultsTable } from './strategic.tables';

/**
 * Strategic Onboarding API, for the Onboarding portal, the CRM, User
 * Management, the CRM app and MCP alike. City admins read their own city;
 * contacts, files and every change need an onboarding or CRM manager.
 */

interface Page {
  query?: TableQueryInput | null;
}
interface Around extends Page {
  anchor_id: string;
  job_id?: string | null;
}
interface Pair {
  anchor_id: string;
  target_id: string;
}

const HISTORY = 20;

const resolvers = {
  Query: {
    strategicAnchorsTable: (_p: unknown, args: Page & { type: StrategicType }, ctx: GraphQLContext) => anchorsTable(args.type, args.query, strategicReader(ctx)),
    strategicEntity: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => strategicService.entity(strategicReader(ctx), args.id),
    strategicResearchJob: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => strategicService.job(strategicReader(ctx), args.id),
    strategicResearchJobs: (_p: unknown, args: { anchor_id: string; limit?: number | null }, ctx: GraphQLContext) =>
      strategicService.history(strategicReader(ctx), args.anchor_id, args.limit ?? HISTORY),
    async strategicResultsTable(_p: unknown, args: Around, ctx: GraphQLContext) {
      const viewer = strategicReader(ctx);
      await seenEntity(viewer, args.anchor_id);
      return resultsTable(args.anchor_id, args.job_id ?? null, args.query, viewer);
    },
    async strategicMapNetwork(_p: unknown, args: Around, ctx: GraphQLContext) {
      const viewer = strategicReader(ctx);
      return mapNetwork(await seenEntity(viewer, args.anchor_id), args.job_id ?? null, args.query, viewer);
    },
    strategicContact: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => strategicService.contact(strategicWriter(ctx), args.id),
    strategicScoreEvidence: (_p: unknown, args: Pair, ctx: GraphQLContext) => strategicService.scoreEvidence(strategicReader(ctx), args.anchor_id, args.target_id),
    strategicLeadNetwork: (_p: unknown, args: { type: StrategicType; lead_id: string }, ctx: GraphQLContext) => strategicService.leadNetwork(strategicReader(ctx), args.type, args.lead_id),
    strategicUserNetwork: (_p: unknown, args: { user_id: string }, ctx: GraphQLContext) => strategicService.userNetwork(strategicReader(ctx), args.user_id),
    strategicSettings(_p: unknown, _a: unknown, ctx: GraphQLContext) {
      strategicReader(ctx);
      return strategicService.settings();
    },
    strategicSchedules(_p: unknown, _a: unknown, ctx: GraphQLContext) {
      strategicWriter(ctx);
      return strategicService.schedules();
    },
    strategicShortlists: (_p: unknown, args: { anchor_id: string }, ctx: GraphQLContext) => shortlistService.list(strategicReader(ctx), args.anchor_id),
    strategicDuplicates(_p: unknown, args: { type: StrategicType; input: CandidateInput }, ctx: GraphQLContext) {
      strategicWriter(ctx);
      return strategicService.checkDuplicates(args.type, args.input);
    },
    strategicExport: (_p: unknown, args: Around & { format: ExportFormat }, ctx: GraphQLContext) =>
      exportNetwork(strategicWriter(ctx), { anchorId: args.anchor_id, jobId: args.job_id ?? null, query: args.query, format: args.format }),
  },
  Mutation: {
    resolveStrategicLocation: (_p: unknown, args: { id: string; refresh?: boolean | null }, ctx: GraphQLContext) =>
      strategicService.resolveLocation(strategicWriter(ctx), args.id, args.refresh === true),
    startStrategicResearch: (_p: unknown, args: { anchor_ids: string[]; input: unknown }, ctx: GraphQLContext) => strategicService.start(strategicWriter(ctx), args.anchor_ids, args.input),
    cancelStrategicResearch: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => strategicService.cancel(strategicWriter(ctx), args.id),
    retryStrategicResearch: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => strategicService.retry(strategicWriter(ctx), args.id),
    refreshStrategicResearch: (_p: unknown, args: { anchor_id: string; target_id?: string | null }, ctx: GraphQLContext) =>
      strategicService.refresh(strategicWriter(ctx), args.anchor_id, args.target_id ?? null),
    scheduleStrategicResearch: (_p: unknown, args: { anchor_id: string; every_days: number; input: unknown }, ctx: GraphQLContext) =>
      strategicService.schedule(strategicWriter(ctx), args.anchor_id, args.every_days, args.input),
    deleteStrategicSchedule: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => strategicService.deleteSchedule(strategicWriter(ctx), args.id),
    calculateStrategicCompatibility: (_p: unknown, args: Pair, ctx: GraphQLContext) => strategicService.calculateCompatibility(strategicWriter(ctx), args.anchor_id, args.target_id),
    refreshStrategicRoute: (_p: unknown, args: Pair, ctx: GraphQLContext) => strategicService.route(strategicWriter(ctx), args.anchor_id, args.target_id),
    syncStrategicCrm: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => strategicService.syncCrm(strategicWriter(ctx), args.id),
    saveStrategicShortlist: (_p: unknown, args: { input: ShortlistInput }, ctx: GraphQLContext) => shortlistService.save(strategicWriter(ctx), args.input),
    deleteStrategicShortlist: (_p: unknown, args: { id: string }, ctx: GraphQLContext) => shortlistService.remove(strategicWriter(ctx), args.id),
    updateStrategicSettings: (_p: unknown, args: { input: CompatibilityWeights }, ctx: GraphQLContext) => strategicService.saveSettings(strategicWriter(ctx), args.input),
  },
};

type RootField = (parent: unknown, args: unknown, ctx: GraphQLContext) => unknown;

/** Who is asking comes first: anybody but staff is refused before the switch is read, so it tells them nothing. */
export const staffFirst = (fields: object) =>
  Object.fromEntries(
    Object.entries(fields as Record<string, RootField>).map(([field, resolve]) => {
      const guarded: RootField = async (parent, args, ctx) => {
        strategicReader(ctx);
        return await resolve(parent, args, ctx);
      };
      return [field, guarded];
    })
  );

/** Switched off, the whole API refuses; researches already running finish. */
const gated = gateResolvers(resolvers, STRATEGIC_FLAG);

export const strategicResolvers = { Query: staffFirst(gated.Query), Mutation: staffFirst(gated.Mutation) };
