import { communicationLogService } from './communicationLog.service';
import type { CommsLogEntity, CommsLogType } from './communicationLog.model';
import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { GraphQLError } from 'graphql';
import { summarizeCall } from '@modules/crm/call/call.summary';
import '@modules/crm/call/call.speech';
import { vpsPrivateNameFromFileId, signedVpsPrivateUrl } from '@modules/platform/upload/vpsMediaStore';

const CRM_READ = ['SUPER_ADMIN', 'CRM_MANAGER', 'CITY_ADMIN', 'ZONAL_ADMIN', 'SUPPORT_USER'];

export const communicationLogResolvers = {
  CommunicationLog: {
    /**
     * A recording in our private store (Vobiz calls) answers 404 without a
     * token, so each read hands out a link good for a few minutes; every other
     * recording address is returned as stored.
     */
    recording_url: async (log: { recording_url?: string | null; recording_file_id?: string | null }) => {
      const name = vpsPrivateNameFromFileId(log.recording_file_id);
      if (!name) return log.recording_url ?? null;
      return (await signedVpsPrivateUrl(name)).url;
    },
  },
  Query: {
    communicationLogs: async (
      _p: unknown,
      args: {
        filter?: {
          entity_type?: CommsLogEntity | null;
          entity_id?: string | null;
          type?: CommsLogType | null;
          status?: string | null;
          search?: string | null;
          from_date?: string | null;
          to_date?: string | null;
        } | null;
        limit?: number | null;
        offset?: number | null;
      },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, CRM_READ);
      return communicationLogService.list(args.filter ?? {}, {
        limit: args.limit ?? null,
        offset: args.offset ?? null,
      });
    },
    communicationLog: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, CRM_READ);
      return communicationLogService.get(args.id);
    },
  },
  Mutation: {
    requestCommunicationTranscript: async (
      _p: unknown,
      args: { id: string },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, CRM_READ);
      // The summary follows the transcript (call.speech.ts).
      return communicationLogService.requestTranscript(args.id);
    },
    summarizeCommunicationLog: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, CRM_READ);
      const log = await summarizeCall(args.id, { force: true });
      if (!log) throw new GraphQLError('Log not found', { extensions: { code: 'NOT_FOUND' } });
      return log;
    },
  },
};
