import { Schema, type Types } from 'mongoose';
import type { AudienceKind, AudienceMode, RuleMatch } from '../crmAudience/crmAudience.types';
import { SKIP_REASONS, type SkipReason } from './campaign.types';
import type { CampaignUtm } from './campaignUtm';

/**
 * What every campaign document carries beside its own content, whichever
 * channel it belongs to: what it is for, who it was aimed at, what the audience
 * came to, and where the engine is with it.
 */

interface SnapshotRule {
  field: string;
  op: string;
  value?: string | null;
  values?: string[] | null;
}

/** A saved list as it was when the campaign launched: it can change or go, and the campaign still says who it was for. */
export interface AudienceSnapshot {
  list_id: string | null;
  name: string;
  kind: AudienceKind | null;
  mode: AudienceMode | null;
  lead_types: string[];
  search: string;
  filters: SnapshotRule[];
  crm_match: RuleMatch;
  crm_groups: { match: RuleMatch; rules: SnapshotRule[] }[];
  /** Lists whose people were left out, by name. */
  excluded: { list_id: string; name: string }[];
}

/** What the audience came to when the campaign was prepared. */
export interface CampaignCheck {
  total: number;
  reachable: number;
  skips: { reason: SkipReason; count: number }[];
  at: Date;
}

export interface CampaignCommon {
  description: string;
  exclude_list_ids: Types.ObjectId[];
  /** People taken out of the audience by hand, and put back over the reason that left them out (campaignByHand.ts). */
  removed_people?: string[];
  forced_people?: string[];
  audience_snapshot: AudienceSnapshot | null;
  check: CampaignCheck | null;
  utm: CampaignUtm | null;
  /** Send inside quiet hours too. */
  ignore_quiet: boolean;
  /** Set when this module's engine launched it; nothing else may be picked up. */
  engine: number | null;
  started_at: Date | null;
  /** When its recipients were written down. */
  prepared_at: Date | null;
  /** Waiting for this moment, and why. */
  hold_until: Date | null;
  hold_reason: string;
  sent_count: number;
  skipped_count: number;
  failed_count: number;
  unique_click_count: number;
  unsubscribe_count: number;
  conversions: number;
  revenue: number;
  conversions_at: Date | null;
}

const skipSchema = new Schema({ reason: { type: String, enum: SKIP_REASONS, required: true }, count: { type: Number, default: 0 } }, { _id: false });

const checkSchema = new Schema<CampaignCheck>(
  {
    total: { type: Number, default: 0 },
    reachable: { type: Number, default: 0 },
    skips: { type: [skipSchema], default: [] },
    at: { type: Date, required: true },
  },
  { _id: false }
);

const utmSchema = new Schema<CampaignUtm>(
  { source: { type: String, default: '' }, medium: { type: String, default: '' }, campaign: { type: String, default: '' } },
  { _id: false }
);

const when = { type: Date, default: null };
const count = { type: Number, default: 0, min: 0 };

/** The common fields, for a campaign schema to spread into its own. */
export const campaignCommonFields = {
  description: { type: String, default: '', trim: true, maxlength: 600 },
  exclude_list_ids: { type: [Schema.Types.ObjectId], default: [] },
  removed_people: { type: [String], default: [] },
  forced_people: { type: [String], default: [] },
  audience_snapshot: { type: Schema.Types.Mixed, default: null },
  check: { type: checkSchema, default: null },
  utm: { type: utmSchema, default: null },
  ignore_quiet: { type: Boolean, default: false },
  engine: { type: Number, default: null },
  started_at: when,
  prepared_at: when,
  hold_until: when,
  hold_reason: { type: String, default: '' },
  sent_count: count,
  skipped_count: count,
  failed_count: count,
  unique_click_count: count,
  unsubscribe_count: count,
  conversions: count,
  revenue: count,
  conversions_at: when,
};
