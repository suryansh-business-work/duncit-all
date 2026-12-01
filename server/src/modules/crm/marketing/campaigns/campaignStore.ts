import type { FoundSource, FoundVia } from '../contactMap/contactMap.types';
import type { PipelineStage, Types } from 'mongoose';
import type { AuthUser } from '@context';
import type { TableEntityConfig, TableQueryInput } from '@utils/table-query';
import type { AudienceKind, AudienceMode } from '../crmAudience/crmAudience.types';
import type { CampaignAudienceKind, CampaignChannel, CampaignPersonType, CampaignState, RecipientStatus, SkipReason } from './campaign.types';
import type { AudienceSnapshot } from './campaignCommon';

/**
 * How one channel's campaigns are read and acted on as campaigns. Each channel
 * keeps its own document; a store says where it is and how it reads as the one
 * shape every campaign screen, table and history shows.
 */

/** A campaign, whichever channel it is, as the tables list it. */
export interface CampaignRow {
  _id: Types.ObjectId;
  campaign_id: string;
  channel: CampaignChannel;
  name: string;
  description: string;
  state: CampaignState;
  audience_kind: CampaignAudienceKind;
  audience_list_id: Types.ObjectId | null;
  audience_name: string;
  audience_list_kind: AudienceKind | null;
  audience_mode: AudienceMode | null;
  scheduled_at: Date | null;
  started_at: Date | null;
  sent_at: Date | null;
  ends_at: Date | null;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  error: string | null;
  hold_until: Date | null;
  hold_reason: string;
  total: number;
  reachable: number;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  replied: number;
  dismissed: number;
  unsubscribed: number;
  skipped: number;
  failed: number;
  /** Social posts only: how many the network no longer has. */
  deleted_posts?: number;
  opens: number;
  clicks: number;
  machine_opens: number;
  conversions: number;
  revenue: number;
  cost: number;
}

/** A count an older document may not have. */
export const zero = (field: string) => ({ $ifNull: [`$${field}`, 0] });

/** A field's value as one of ours: what it is paired with, or the last resort. */
export const paired = (field: string, pairs: readonly (readonly [string, string])[], otherwise: string) =>
  pairs.reduceRight<unknown>((rest, [value, ours]) => ({ $cond: [{ $eq: [field, value] }, ours, rest] }), otherwise);

export const NONE = { $literal: 0 };

/** What every channel that writes to people stores alike, as a row shows it. */
export const MESSAGE_ROW: PipelineStage.Project['$project'] = {
  campaign_id: 1,
  name: 1,
  description: { $ifNull: ['$description', ''] },
  state: '$status',
  audience_list_id: 1,
  audience_name: { $ifNull: ['$audience_snapshot.name', ''] },
  audience_list_kind: { $ifNull: ['$audience_snapshot.kind', null] },
  audience_mode: { $ifNull: ['$audience_snapshot.mode', null] },
  scheduled_at: 1,
  started_at: { $ifNull: ['$started_at', '$sent_at'] },
  sent_at: 1,
  ends_at: { $literal: null },
  created_at: 1,
  updated_at: 1,
  created_by: 1,
  error: 1,
  hold_until: { $ifNull: ['$hold_until', null] },
  hold_reason: { $ifNull: ['$hold_reason', ''] },
  total: { $ifNull: ['$check.total', '$recipient_count'] },
  reachable: { $ifNull: ['$check.reachable', '$recipient_count'] },
  dismissed: NONE,
  unsubscribed: zero('unsubscribe_count'),
  skipped: zero('skipped_count'),
  clicks: zero('click_count'),
  machine_opens: NONE,
  conversions: zero('conversions'),
  revenue: zero('revenue'),
};

/** A collection an aggregation can start on. */
export interface AggregateModel {
  aggregate<T>(pipeline: PipelineStage[]): PromiseLike<T[]>;
  collection: { name: string };
}

export interface CampaignLinkRow {
  index: number;
  url: string;
  kind: string;
  clicks: number;
  people: number;
  last_at: Date | null;
}

/** Everything a campaign's own page shows beyond its row, as the channel keeps it. */
export interface CampaignDetailParts {
  audience: AudienceSnapshot | null;
  skips: { reason: SkipReason; count: number }[];
  links: CampaignLinkRow[];
  /** The channel's own content, under the name its GraphQL field has. */
  content: Record<string, unknown>;
}

/** One person a campaign was for, whichever channel. */
export interface RecipientRow {
  id: string;
  campaign_id: string;
  /** Set when the store holds more than one channel. */
  channel?: CampaignChannel;
  /** What it was called, for something sent with no campaign behind it. */
  title?: string;
  person_type: CampaignPersonType;
  person_id: string | null;
  name: string;
  address: string;
  /** Set when the address is one the contact mapping found. */
  found_via?: FoundVia | null;
  found_source?: FoundSource | null;
  status: RecipientStatus;
  reason_code: SkipReason | '';
  reason: string;
  sent_at: Date | null;
  delivered_at: Date | null;
  opened_at: Date | null;
  open_count: number;
  clicked_at: Date | null;
  click_count: number;
  replied_at: Date | null;
  dismissed_at: Date | null;
  unsubscribed_at: Date | null;
  conversions: number;
  revenue: number;
  cost: number;
  created_at: Date;
}

/** Which of a campaign's people are asked for. */
export const RECIPIENT_FILTERS = [
  'ALL',
  'PENDING',
  'SENT',
  'DELIVERED',
  'OPENED',
  'NOT_OPENED',
  'CLICKED',
  'NOT_CLICKED',
  'REPLIED',
  'UNSUBSCRIBED',
  'DISMISSED',
  'CONVERTED',
  'SKIPPED',
  'FAILED',
] as const;
export type RecipientFilter = (typeof RECIPIENT_FILTERS)[number];

export interface RecipientPage {
  rows: RecipientRow[];
  total: number;
  page: number;
  page_size: number;
}

/** Where one channel keeps who its campaigns were for. */
export interface RecipientSource {
  /** The fields that say what each filter asks, as this channel stores them. */
  filter(which: RecipientFilter): Record<string, unknown>;
  page(match: Record<string, unknown>, query: TableQueryInput | null | undefined, masked: boolean): Promise<RecipientPage>;
  /** Every row that matches, oldest first, for a file or a list. */
  all(match: Record<string, unknown>): Promise<RecipientRow[]>;
  byId(id: string): Promise<RecipientRow | null>;
  /** Whether anybody it was for is a CRM lead. */
  hasLeads(campaignId: string): Promise<boolean>;
  /** One person's rows: theirs by id, and by the addresses they were reached on. */
  ofPerson(person: PersonKeys): Promise<RecipientRow[]>;
}

/** Everything a person may have been written to as. */
export interface PersonKeys {
  type: CampaignPersonType;
  id: string;
  emails: string[];
  numbers: string[];
  /** The account behind them, when there is one. */
  user_id: string | null;
}

export type CampaignAction = 'EDIT' | 'LAUNCH' | 'PAUSE' | 'RESUME' | 'CANCEL' | 'RETRY' | 'END' | 'DELETE' | 'DUPLICATE';

export interface CampaignStore {
  channels: readonly CampaignChannel[];
  model: AggregateModel;
  /** The stages that read its documents as rows of this channel. */
  stages(channel: CampaignChannel): PipelineStage[];
  detail(campaignId: string): Promise<CampaignDetailParts>;
  recipients: RecipientSource | null;
  /** The lists a stored campaign names: its own and the ones it leaves out. */
  listIds(campaignId: string): Promise<string[]>;
  /** What can be done with it now; `row` is how it stands. */
  actions(row: CampaignRow): CampaignAction[];
  /** `by` is whoever asked: what they may send out alone is the channel's to say. */
  launch(campaignId: string, at: Date | null, by: AuthUser): Promise<void>;
  pause?(campaignId: string): Promise<void>;
  resume?(campaignId: string): Promise<void>;
  cancel(campaignId: string, by: AuthUser): Promise<void>;
  retry?(campaignId: string, by: AuthUser): Promise<void>;
  /** Stop showing something that is being shown. */
  end?(campaignId: string): Promise<void>;
  remove(campaignId: string): Promise<void>;
}

/** Sorting, searching and filtering campaigns of any channel. */
export const CAMPAIGN_TABLE: TableEntityConfig = {
  searchFields: ['name', 'description', 'audience_name'],
  sortFields: {
    name: 'name',
    channel: 'channel',
    state: 'state',
    audience: 'audience_name',
    reachable: 'reachable',
    sent: 'sent',
    delivered: 'delivered',
    opened: 'opened',
    clicked: 'clicked',
    unsubscribed: 'unsubscribed',
    conversions: 'conversions',
    revenue: 'revenue',
    cost: 'cost',
    scheduled_at: 'scheduled_at',
    sent_at: 'sent_at',
    created_at: 'created_at',
  },
  filterFields: {
    name: { type: 'string' },
    channel: { type: 'enum' },
    state: { type: 'enum' },
    audience: { path: 'audience_name', type: 'string' },
    reachable: { type: 'number' },
    sent: { type: 'number' },
    delivered: { type: 'number' },
    opened: { type: 'number' },
    clicked: { type: 'number' },
    unsubscribed: { type: 'number' },
    conversions: { type: 'number' },
    revenue: { type: 'number' },
    cost: { type: 'number' },
    scheduled_at: { type: 'date' },
    sent_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/** What can be done with a message campaign, email or WhatsApp, as it stands. */
export function messageActions({ state, sent, failed }: Pick<CampaignRow, 'state' | 'sent' | 'failed'>): CampaignAction[] {
  switch (state) {
    case 'DRAFT':
      return ['EDIT', 'LAUNCH', 'DUPLICATE', 'DELETE'];
    case 'SCHEDULED':
      return ['EDIT', 'LAUNCH', 'CANCEL', 'DUPLICATE'];
    case 'SENDING':
      return ['PAUSE', 'CANCEL', 'DUPLICATE'];
    case 'PAUSED':
      return ['RESUME', 'CANCEL', 'DUPLICATE'];
    default:
      return [...(failed > 0 && state !== 'CANCELLED' ? (['RETRY'] as const) : []), 'DUPLICATE', ...(sent === 0 ? (['DELETE'] as const) : [])];
  }
}
