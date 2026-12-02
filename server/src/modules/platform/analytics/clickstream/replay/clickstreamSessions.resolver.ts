import { GraphQLError } from 'graphql';
import type { GraphQLContext } from '@context';
import { requireClickstream } from '../access/clickstreamAccess';
import { clickstreamScope, type ClickstreamFilterInput } from '../analytics/clickstreamFilter';
import { recordClickstreamAudit } from '../audit/clickstreamAudit.recorder';
import { isServerFeatureOn } from '../config/clickstreamConfig.flags';
import { clickstreamSimulatorService } from '../simulator/clickstreamSimulator.service';
import { getRecording, listRecordings, listSessions, sessionReplay, sessionReport, sessionTimeline } from './clickstreamSessions';

type Filtered = { filter?: ClickstreamFilterInput | null };

const needReason = (reason: string | null | undefined) => {
  if (!reason?.trim()) throw new GraphQLError('Say why you are opening this.', { extensions: { code: 'BAD_USER_INPUT' } });
};

/** One session's events are one person's activity: the User Analytics permission, audited. */
async function timelineFor(ctx: GraphQLContext, sessionId: string, operation: string, reason?: string | null) {
  const actor = await requireClickstream(ctx, 'clickstream.analytics.user.view', operation);
  await recordClickstreamAudit({ category: 'DATA_ACCESS', action: operation, actor, reason: reason ?? '', scope: { session_id: sessionId } });
  return sessionTimeline(sessionId);
}

const simulatorActor = (ctx: GraphQLContext, operation: string) => requireClickstream(ctx, 'clickstream.simulator.access', operation);

export const clickstreamSessionResolvers = {
  Query: {
    listClickstreamSessions: async (
      _p: unknown,
      args: Filtered & { has_replay?: boolean | null; has_recording?: boolean | null; has_errors?: boolean | null; has_frustration?: boolean | null; page?: number | null; page_size?: number | null },
      ctx: GraphQLContext
    ) => {
      const actor = await requireClickstream(ctx, args.filter?.user_id ? 'clickstream.analytics.user.view' : 'clickstream.analytics.global.view', 'listClickstreamSessions');
      if (args.filter?.user_id) await recordClickstreamAudit({ category: 'DATA_ACCESS', action: 'listClickstreamSessions', actor, scope: { user_id: args.filter.user_id } });
      return listSessions(clickstreamScope(args.filter), args, args.page, args.page_size);
    },
    getClickstreamSession: (_p: unknown, args: { session_id: string; reason?: string | null }, ctx: GraphQLContext) => timelineFor(ctx, args.session_id, 'getClickstreamSession', args.reason),
    getClickstreamSessionTimeline: (_p: unknown, args: { session_id: string; reason?: string | null }, ctx: GraphQLContext) =>
      timelineFor(ctx, args.session_id, 'getClickstreamSessionTimeline', args.reason),
    getClickstreamSessionReplay: async (_p: unknown, args: { session_id: string; reason: string }, ctx: GraphQLContext) => {
      needReason(args.reason);
      const actor = await requireClickstream(ctx, 'clickstream.replays.view', 'getClickstreamSessionReplay');
      await recordClickstreamAudit({ category: 'DATA_ACCESS', action: 'getClickstreamSessionReplay', actor, reason: args.reason, scope: { session_id: args.session_id } });
      return sessionReplay(args.session_id);
    },
    listClickstreamRecordings: async (_p: unknown, args: Filtered & { page?: number | null; page_size?: number | null }, ctx: GraphQLContext) => {
      await requireClickstream(ctx, 'clickstream.recordings.view', 'listClickstreamRecordings');
      return listRecordings(clickstreamScope(args.filter), args.page, args.page_size);
    },
    getClickstreamRecording: async (_p: unknown, args: { id: string; reason: string }, ctx: GraphQLContext) => {
      needReason(args.reason);
      const actor = await requireClickstream(ctx, 'clickstream.recordings.view', 'getClickstreamRecording');
      await recordClickstreamAudit({ category: 'DATA_ACCESS', action: 'getClickstreamRecording', actor, reason: args.reason, scope: { recording_id: args.id } });
      return getRecording(args.id);
    },
    getClickstreamSimulatorStatus: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      await simulatorActor(ctx, 'getClickstreamSimulatorStatus');
      return clickstreamSimulatorService.status();
    },
    generateClickstreamTestCase: async (_p: unknown, args: { session_id: string }, ctx: GraphQLContext) =>
      clickstreamSimulatorService.generateTestCase(await simulatorActor(ctx, 'generateClickstreamTestCase'), args.session_id),
    exportClickstreamSessionReport: async (_p: unknown, args: { session_id: string; reason: string }, ctx: GraphQLContext) => {
      needReason(args.reason);
      const actor = await requireClickstream(ctx, 'clickstream.export', 'exportClickstreamSessionReport');
      if (!(await isServerFeatureOn('data_export'))) throw new GraphQLError('Data Export is switched off in Clickstream configuration.', { extensions: { code: 'FEATURE_DISABLED' } });
      await recordClickstreamAudit({ category: 'EXPORT', action: 'exportClickstreamSessionReport', actor, reason: args.reason, scope: { session_id: args.session_id } });
      return sessionReport(args.session_id);
    },
  },
  Mutation: {
    replicateClickstreamSession: async (_p: unknown, args: { session_id: string }, ctx: GraphQLContext) =>
      clickstreamSimulatorService.replicate(ctx, await simulatorActor(ctx, 'replicateClickstreamSession'), args.session_id),
    replayClickstreamEvent: async (_p: unknown, args: { session_id: string; event_id: string }, ctx: GraphQLContext) =>
      clickstreamSimulatorService.replicate(ctx, await simulatorActor(ctx, 'replayClickstreamEvent'), args.session_id, args.event_id),
    reproduceClickstreamError: async (_p: unknown, args: { session_id: string }, ctx: GraphQLContext) =>
      clickstreamSimulatorService.reproduceError(ctx, await simulatorActor(ctx, 'reproduceClickstreamError'), args.session_id),
    compareClickstreamSession: async (_p: unknown, args: { session_id: string }, ctx: GraphQLContext) =>
      clickstreamSimulatorService.compare(ctx, await simulatorActor(ctx, 'compareClickstreamSession'), args.session_id),
  },
};
