import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { logs } from '@observability/log';
import { escapedSearchRegex, runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { VENUE_PLAN_REQUEST_STATUSES, VenuePlanRequestModel, type IVenuePlanRequest } from './venuePlanRequest.model';
import { announcePlanRequest, confirmPlanRequest } from './venuePlanRequest.notify';
import { parseOrRefuse, planRequestStatusSchema, submitPlanRequestSchema } from './venuePlanRequest.validator';

const LOG = 'venue-plan-request';

/** The same request sent again this soon is a double click or a retry, not a second request. */
export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

/** Allowlists for the shared table engine (DUNCIT TABLE CONTRACT v1). */
const REQUEST_TABLE_CONFIG: TableEntityConfig = {
  searchFields: [],
  sortFields: {
    created_at: 'created_at',
    plan: 'plan',
    name: 'name',
    email: 'email',
    phone_number: 'phone_number',
    status: 'status',
  },
  filterFields: {
    status: { type: 'enum' },
    plan: { type: 'enum' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const requestPub = (d: IVenuePlanRequest) => ({
  id: d._id.toHexString(),
  plan: d.plan,
  name: d.name,
  email: d.email,
  phone_extension: d.phone_extension,
  phone_number: d.phone_number,
  description: d.description,
  source: d.source,
  status: d.status,
  note: d.note,
  created_at: d.created_at.toISOString(),
  updated_at: d.updated_at.toISOString(),
});

/** Name, email or number — one box, three columns. */
function searchFilter(search: string | null | undefined): Record<string, unknown> {
  const term = (search ?? '').trim();
  if (!term) return {};
  const pattern = escapedSearchRegex(term);
  return { $or: [{ name: pattern }, { email: pattern }, { phone_number: pattern }] };
}

const notFound = () => new GraphQLError('Plan request not found', { extensions: { code: 'NOT_FOUND' } });

export const venuePlanRequestService = {
  /**
   * Saves a visitor's request, posts it on Slack and mails them a confirmation.
   *
   * The row is written first: Slack and the email are told afterwards and
   * neither can fail the request (both log what went wrong). The same request
   * from the same mailbox inside DUPLICATE_WINDOW_MS is answered `ok` without
   * a second row, post or email.
   */
  async submit(input: unknown) {
    const values = await parseOrRefuse(submitPlanRequestSchema, input);
    const duplicate = await VenuePlanRequestModel.exists({
      email: values.email,
      plan: values.plan,
      description: values.description,
      created_at: { $gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
    });
    if (duplicate) {
      logs.server.info(LOG, 'submit', { msg: 'Repeated plan request ignored', request_id: String(duplicate._id) });
      return { ok: true, message: null };
    }

    const doc = await VenuePlanRequestModel.create({ ...values, source: 'WEBSITE', status: 'NEW' });
    logs.server.info(LOG, 'submit', { msg: 'Plan request received', request_id: doc._id.toHexString(), plan: doc.plan });
    announcePlanRequest(doc);
    await confirmPlanRequest(doc);
    return { ok: true, message: null };
  },

  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IVenuePlanRequest>(
      VenuePlanRequestModel,
      searchFilter(input?.search),
      { ...input, search: null },
      REQUEST_TABLE_CONFIG
    );
    return { rows: docs.map(requestPub), total, page, page_size };
  },

  /** The counts above the table — one aggregate. */
  async summary() {
    const rows = await VenuePlanRequestModel.aggregate<{ _id: string; count: number }>([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
    const countOf = new Map(rows.map((row) => [row._id, row.count]));
    return {
      total: rows.reduce((sum, row) => sum + row.count, 0),
      by_status: VENUE_PLAN_REQUEST_STATUSES.map((status) => ({ status, count: countOf.get(status) ?? 0 })),
    };
  },

  /** Move a request along, with the team's note. A note left out keeps the one saved. */
  async setStatus(input: unknown, actorId: string) {
    const { id, status, note } = await parseOrRefuse(planRequestStatusSchema, input);
    if (!isValidObjectId(id)) throw notFound();
    const doc = await VenuePlanRequestModel.findByIdAndUpdate(
      id,
      { $set: { status, ...(note === undefined ? {} : { note }) } },
      { new: true, runValidators: true }
    );
    if (!doc) throw notFound();
    logs.server.info(LOG, 'setStatus', { msg: 'Plan request status changed', request_id: id, status, actor_id: actorId });
    return requestPub(doc);
  },
};
