import type { GraphQLContext } from '@context';
import { requireRole } from '@middleware/rbac';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { COMMUNICATION_TABLE, toCommunicationPub } from '@modules/clubs/clubWhatsapp/clubWa.service';
import { whatsappActivity } from './waActivity.service';
import { WaCommunicationModel, type IWaCommunication } from './waCommunication.model';
import { WaGroupActionModel, type IWaGroupAction } from './waGroupAction.model';

/** Who reads WhatsApp activity: the people who run messaging, CRM and marketing. */
// AGENTS_MANAGER reads the club automation's messages in the Agents console.
export const WA_ACTIVITY_ROLES = ['SUPER_ADMIN', 'COMMUNICATIONS_MANAGER', 'CRM_MANAGER', 'MARKETING_MANAGER', 'AGENTS_MANAGER'] as const;

export const GROUP_ACTION_TABLE: TableEntityConfig = {
  searchFields: ['group_name', 'group_jid', 'initiated_by_name', 'error'],
  sortFields: { created_at: 'created_at', action: 'action' },
  filterFields: { action: { type: 'enum' }, source: { type: 'enum' }, ok: { type: 'boolean' }, created_at: { type: 'date' } },
  defaultSort: { created_at: -1 },
};

const toGroupActionPub = (row: IWaGroupAction) => ({
  id: String(row._id),
  action: row.action,
  provider: row.provider,
  account_phone: row.account_phone,
  group_jid: row.group_jid,
  group_name: row.group_name,
  people_count: row.people_count,
  source: row.source,
  initiated_by_name: row.initiated_by_name,
  ok: row.ok,
  error: row.error,
  created_at: row.created_at.toISOString(),
});

export const waActivityResolvers = {
  Query: {
    whatsappActivity: async (_p: unknown, args: { from?: string | null; to?: string | null }, ctx: GraphQLContext) => {
      requireRole(ctx, WA_ACTIVITY_ROLES);
      return whatsappActivity(args.from, args.to);
    },
    whatsappCommunicationsTable: async (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, WA_ACTIVITY_ROLES);
      const { docs, total, page, page_size } = await runTableQuery<IWaCommunication>(WaCommunicationModel, {}, args.query, COMMUNICATION_TABLE);
      return { rows: docs.map(toCommunicationPub), total, page, page_size };
    },
    whatsappGroupActionsTable: async (_p: unknown, args: { query?: TableQueryInput | null }, ctx: GraphQLContext) => {
      requireRole(ctx, WA_ACTIVITY_ROLES);
      const { docs, total, page, page_size } = await runTableQuery<IWaGroupAction>(WaGroupActionModel, {}, args.query, GROUP_ACTION_TABLE);
      return { rows: docs.map(toGroupActionPub), total, page, page_size };
    },
  },
};
