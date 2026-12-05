import type { PipelineStage } from 'mongoose';
import { WaCampaignModel } from '@modules/crm/marketing/waCampaign.model';
import { WaCampaignRecipientModel } from '@modules/crm/marketing/waCampaignRecipient.model';
import { buildTableFilter, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { WaCommunicationModel } from '../waCommunication.model';
import { WaMessageLogModel } from '../waMessageLog.model';
import { campaignTemplatePairs, catalogue } from './delivery.catalogue';
import { COMMUNICATION_STATE, MESSAGE_LOG_SOURCE, MESSAGE_LOG_STATE, RECIPIENT_STATE } from './delivery.expressions';

/**
 * One row per WhatsApp MESSAGE, whichever record holds it and whichever
 * provider carried it: the automatic/test/OTP log, campaign recipients, and
 * the communication log (OpenWA and the newer senders). Each half is projected
 * onto one shape with its delivery state worked out on the server, so the
 * table can filter, sort and page across all of them in one query.
 *
 * Only the date range is applied inside each collection (it is the one filter
 * every collection indexes); everything else applies to the projected rows.
 */

export const DELIVERY_ROW_KINDS = ['MESSAGE', 'RECIPIENT', 'COMMUNICATION'] as const;
export type DeliveryRowKind = (typeof DELIVERY_ROW_KINDS)[number];

const TEXT = (path: string) => ({ $ifNull: [path, ''] });
const NUMBER = (path: string) => ({ $ifNull: [path, 0] });
/** The provider's own failure text first; else the reason the row recorded. */
const FAILURE = (own: string, fallback: string) => ({
  $cond: [{ $gt: [TEXT(own), ''] }, own, TEXT(fallback)],
});

const DATE_ONLY: TableEntityConfig = {
  searchFields: [],
  sortFields: {},
  filterFields: { created_at: { type: 'date' } },
  defaultSort: { created_at: -1 },
};

/** Filters and search over the projected names. */
const PROJECTED: TableEntityConfig = {
  searchFields: ['recipient_name', 'phone', 'campaign', 'template', 'message_id', 'failure_reason'],
  sortFields: {},
  filterFields: {
    kind: { type: 'enum' },
    provider: { type: 'enum' },
    campaign: { type: 'string' },
    template: { type: 'string' },
    recipient_name: { type: 'string' },
    phone: { type: 'string' },
    message_id: { type: 'string' },
    category: { type: 'enum' },
    source: { type: 'enum' },
    message_status: { type: 'enum' },
    delivery_status: { type: 'enum' },
    failure_reason: { type: 'string' },
    failure_code: { type: 'string' },
    cost: { type: 'number' },
    updated_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

const SORTABLE = new Set([
  'created_at',
  'updated_at',
  'provider',
  'recipient_name',
  'phone',
  'campaign',
  'template',
  'category',
  'source',
  'message_status',
  'delivery_status',
  'failure_reason',
  'cost',
]);

function messageBranch(pairs: { c: string; t: string }[]): PipelineStage.FacetPipelineStage[] {
  const template = {
    $let: {
      vars: {
        bound: {
          $first: {
            $filter: {
              input: { $literal: pairs },
              cond: { $eq: ['$$this.c', '$campaign'] },
            },
          },
        },
      },
      in: { $ifNull: ['$$bound.t', ''] },
    },
  };
  return [
    {
      $project: {
        _id: 0,
        id: { $toString: '$_id' },
        kind: { $literal: 'MESSAGE' },
        provider: { $literal: 'AISENSY' },
        created_at: '$created_at',
        updated_at: '$updated_at',
        recipient_name: TEXT('$user_name'),
        phone: TEXT('$destination'),
        campaign: TEXT('$campaign'),
        template,
        category: TEXT('$template_category'),
        source: MESSAGE_LOG_SOURCE,
        message_status: '$status',
        delivery_status: MESSAGE_LOG_STATE,
        failure_reason: FAILURE('$failure_reason', '$reason'),
        failure_code: TEXT('$failure_code'),
        cost: {
          $cond: [{ $eq: ['$status', 'SENT'] }, { $ifNull: ['$actual_cost', NUMBER('$msg_rate')] }, 0],
        },
        message_id: TEXT('$submitted_message_id'),
      },
    },
  ];
}

const RECIPIENT_BRANCH: PipelineStage.FacetPipelineStage[] = [
  {
    $lookup: {
      from: WaCampaignModel.collection.name,
      localField: 'campaign_id',
      foreignField: 'campaign_id',
      pipeline: [
        {
          $project: {
            _id: 0,
            wa_campaign_name: 1,
            template_name: 1,
            template_category: 1,
          },
        },
      ],
      as: 'c',
    },
  },
  { $set: { c: { $first: '$c' } } },
  {
    $project: {
      _id: 0,
      id: { $toString: '$_id' },
      kind: { $literal: 'RECIPIENT' },
      provider: { $literal: 'AISENSY' },
      created_at: '$created_at',
      updated_at: '$updated_at',
      recipient_name: {
        $cond: [{ $gt: [TEXT('$name'), ''] }, '$name', TEXT('$record_name')],
      },
      phone: TEXT('$destination'),
      campaign: TEXT('$c.wa_campaign_name'),
      template: TEXT('$c.template_name'),
      category: TEXT('$c.template_category'),
      source: { $literal: 'CAMPAIGN' },
      message_status: '$status',
      delivery_status: RECIPIENT_STATE,
      failure_reason: FAILURE('$failure_reason', '$reason'),
      failure_code: TEXT('$failure_code'),
      cost: NUMBER('$cost'),
      message_id: TEXT('$submitted_message_id'),
    },
  },
];

const COMMUNICATION_BRANCH: PipelineStage.FacetPipelineStage[] = [
  {
    $project: {
      _id: 0,
      id: { $toString: '$_id' },
      kind: { $literal: 'COMMUNICATION' },
      provider: '$provider',
      created_at: '$created_at',
      updated_at: '$updated_at',
      recipient_name: TEXT('$destination_name'),
      phone: TEXT('$destination'),
      campaign: TEXT('$campaign_name'),
      template: TEXT('$template_name'),
      category: { $literal: '' },
      source: '$source',
      message_status: '$status',
      delivery_status: COMMUNICATION_STATE,
      failure_reason: TEXT('$error'),
      failure_code: { $literal: '' },
      cost: { $ifNull: ['$actual_cost', NUMBER('$estimated_cost')] },
      message_id: TEXT('$provider_message_id'),
    },
  },
];

/** The union of every send, projected and filtered by date inside each collection. Page and count are the caller's. */
export async function deliveryUnion(input: TableQueryInput | null | undefined): Promise<PipelineStage[]> {
  const pairs = campaignTemplatePairs(await catalogue());
  const dated = buildTableFilter(input, DATE_ONLY);
  const branch = (stages: PipelineStage.FacetPipelineStage[]) => [{ $match: dated }, ...stages] as PipelineStage.UnionWithPipelineStage[];
  return [
    { $match: dated },
    ...messageBranch(pairs),
    {
      $unionWith: {
        coll: WaCampaignRecipientModel.collection.name,
        pipeline: branch(RECIPIENT_BRANCH),
      },
    },
    {
      $unionWith: {
        coll: WaCommunicationModel.collection.name,
        pipeline: branch(COMMUNICATION_BRANCH),
      },
    },
    { $match: buildTableFilter(input, PROJECTED) },
  ];
}

export interface DeliveryRow {
  id: string;
  kind: DeliveryRowKind;
  provider: string;
  created_at: string | null;
  updated_at: string | null;
  recipient_name: string;
  phone: string;
  campaign: string;
  template: string;
  category: string;
  source: string;
  message_status: string;
  delivery_status: string;
  failure_reason: string;
  failure_code: string;
  cost: number;
  message_id: string;
}

const iso = (value: unknown): string | null => (value instanceof Date ? value.toISOString() : null);

function sortOf(input: TableQueryInput | null | undefined): Record<string, 1 | -1> {
  const field = input?.sort_by && SORTABLE.has(input.sort_by) ? input.sort_by : 'created_at';
  return { [field]: input?.sort_dir === 'asc' ? 1 : -1, id: -1 };
}

/** One page of the unified log, newest first by default. */
export async function deliveryTable(input?: TableQueryInput | null) {
  const page = Math.max(1, Math.trunc(input?.page ?? 1));
  const pageSize = Math.min(100, Math.max(1, Math.trunc(input?.page_size ?? 25)));
  const pipeline: PipelineStage[] = [
    ...(await deliveryUnion(input)),
    { $sort: sortOf(input) },
    {
      $facet: {
        rows: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }],
        total: [{ $count: 'value' }],
      },
    },
  ];
  // $facet always answers one document with both facets as lists, empty or not.
  const [result] = await WaMessageLogModel.aggregate<{
    rows: Record<string, unknown>[];
    total: { value: number }[];
  }>(pipeline).allowDiskUse(true);
  const rows = result.rows.map(
    (row) =>
      ({
        ...row,
        created_at: iso(row.created_at),
        updated_at: iso(row.updated_at),
      }) as DeliveryRow
  );
  return {
    rows,
    total: result.total[0]?.value ?? 0,
    page,
    page_size: pageSize,
  };
}
