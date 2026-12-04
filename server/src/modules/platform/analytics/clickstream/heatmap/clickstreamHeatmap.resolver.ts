import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireClickstream } from '../access/clickstreamAccess';
import { clickstreamScope, type ClickstreamFilterInput } from '../analytics/clickstreamFilter';
import { isServerFeatureOn } from '../config/clickstreamConfig.flags';
import { aggregateHeatmapDay, daysBetween } from './clickstreamHeatmap.aggregate';
import { backgroundOf, captureBackground } from './clickstreamHeatmap.background';
import { HEATMAP_KINDS, type HeatmapKind } from './clickstreamHeatmap.model';
import { compareHeatmaps, componentHeatmap, getHeatmap, listHeatmaps, type HeatmapQuery } from './clickstreamHeatmap.read';

type Filtered = { filter?: ClickstreamFilterInput | null };
type HeatmapArgs = Filtered & { screen: string; layout_key?: string | null; kind?: string | null; device_type?: string | null; segment?: string | null };

const bad = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

function kindOf(kind: string | null | undefined): HeatmapKind | null {
  if (!kind) return null;
  if (!(HEATMAP_KINDS as readonly string[]).includes(kind)) throw bad(`kind must be one of ${HEATMAP_KINDS.join(', ')}.`);
  return kind as HeatmapKind;
}

function queryOf(args: HeatmapArgs): HeatmapQuery {
  const segment = args.segment === 'signed_in' || args.segment === 'anonymous' ? args.segment : null;
  return { screen: args.screen, layout_key: args.layout_key, kind: kindOf(args.kind), device_type: args.device_type, segment };
}

/** Heatmaps never narrow to one person: a heatmap is a picture of many. */
function withoutPerson(filter: ClickstreamFilterInput | null | undefined) {
  if (filter?.user_id) throw bad('Heatmaps are drawn over many people; use User Activity to look at one person.');
  return clickstreamScope(filter);
}

const viewer = (ctx: GraphQLContext, operation: string) => requireClickstream(ctx, 'clickstream.heatmaps.view', operation);

async function withBackground<T extends { screen: string; layout_key: string }>(heatmap: T, platform: string | null | undefined) {
  return { ...heatmap, background: await backgroundOf(heatmap.screen, platform, heatmap.layout_key) };
}

export const clickstreamHeatmapResolvers = {
  Query: {
    listClickstreamHeatmaps: async (_p: unknown, args: Filtered & { screen?: string | null; limit?: number | null }, ctx: GraphQLContext) => {
      await viewer(ctx, 'listClickstreamHeatmaps');
      return listHeatmaps(withoutPerson(args.filter), args.screen, args.limit ?? 50);
    },
    getClickstreamHeatmap: async (_p: unknown, args: HeatmapArgs, ctx: GraphQLContext) => {
      await viewer(ctx, 'getClickstreamHeatmap');
      return withBackground(await getHeatmap(withoutPerson(args.filter), queryOf(args)), args.filter?.platform);
    },
    getClickstreamComponentHeatmap: async (_p: unknown, args: Filtered & { screen: string }, ctx: GraphQLContext) => {
      await viewer(ctx, 'getClickstreamComponentHeatmap');
      return componentHeatmap(withoutPerson(args.filter), args.screen);
    },
    compareClickstreamHeatmaps: async (
      _p: unknown,
      args: { screen: string; layout_key?: string | null; kind?: string | null; left: ClickstreamFilterInput; right: ClickstreamFilterInput },
      ctx: GraphQLContext
    ) => {
      await viewer(ctx, 'compareClickstreamHeatmaps');
      const query = queryOf({ screen: args.screen, layout_key: args.layout_key, kind: args.kind });
      const result = await compareHeatmaps({ scope: withoutPerson(args.left), query }, { scope: withoutPerson(args.right), query });
      return { ...result, left: await withBackground(result.left, args.left.platform), right: await withBackground(result.right, args.right.platform) };
    },
  },
  Mutation: {
    generateClickstreamHeatmap: async (_p: unknown, args: { from: string; to: string }, ctx: GraphQLContext) => {
      await viewer(ctx, 'generateClickstreamHeatmap');
      if (!(await isServerFeatureOn('heatmap_processing'))) {
        throw new GraphQLError('Heatmap Processing is switched off in Clickstream configuration.', { extensions: { code: 'FEATURE_DISABLED' } });
      }
      const from = new Date(args.from);
      const to = new Date(args.to);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) throw bad('Give a valid from and to, from before to.');
      const days = daysBetween(from, to, 31);
      let cells = 0;
      let bands = 0;
      for (const day of days) {
        const done = await aggregateHeatmapDay(day);
        cells += done.cells;
        bands += done.scroll_bands;
      }
      return { days, cells, scroll_bands: bands };
    },
    captureClickstreamHeatmapBackground: async (
      _p: unknown,
      args: { session_id: string; screen: string; platform: string; layout_key: string },
      ctx: GraphQLContext
    ) => {
      const actor = await requireClickstream(ctx, 'clickstream.config.manage', 'captureClickstreamHeatmapBackground');
      return captureBackground(ctx, actor, args);
    },
  },
};
