import { Schema, model, type Types } from 'mongoose';
import {
  AUDIENCE_KINDS,
  AUDIENCE_LEAD_TYPES,
  AUDIENCE_MODES,
  LIMITS,
  RULE_MATCHES,
  type AudienceKind,
  type AudienceLeadType,
  type AudienceMode,
  type RuleMatch,
} from './crmAudience/crmAudience.types';

/** One saved criterion, in the shared table-filter shape. */
export interface StoredFilter {
  field: string;
  op: string;
  value?: string | null;
  values: string[];
}

export interface IAudienceList {
  _id: Types.ObjectId;
  kind: AudienceKind;
  mode: AudienceMode;
  lead_types: AudienceLeadType[];
  crm_match: RuleMatch;
  crm_groups: { match: RuleMatch; rules: StoredFilter[] }[];
  members_synced_at: Date | null;
  contacts_checked_at: Date | null;
  contacts_seen_at: Date | null;
  name: string;
  description: string;
  owner: string;
  owner_user_id: Types.ObjectId | null;
  filters: StoredFilter[];
  search: string;
  manual_user_ids: Types.ObjectId[];
  excluded_user_ids: Types.ObjectId[];
  created_by: Types.ObjectId | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * A saved audience list — of Duncit accounts (IN_APP) or of CRM leads (CRM).
 *
 * A LIVE list stores the FILTER CRITERIA, not the people. A FIXED one also
 * stores who matched when it was saved, and a GROWING one everybody who ever
 * has; both in audienceMember.model. Opening the
 * list re-runs the filters, so somebody who signs up tomorrow and matches is in
 * it tomorrow, and the member count is always current rather than a number that
 * was true the day the list was built.
 *
 * `manual_user_ids` is the one exception: people added to the list by hand,
 * unioned with whoever the criteria match. It is a union and not a snapshot, so
 * a list can be a segment, a hand-picked set, or both at once.
 *
 * `excluded_user_ids` is that union's subtraction — the people a marketer took
 * out by hand. Membership is therefore (criteria OR manual) AND NOT excluded.
 */
const audienceFilterSchema = new Schema(
  {
    field: { type: String, required: true },
    op: { type: String, required: true },
    value: { type: String, default: null },
    values: { type: [String], default: [] },
  },
  { _id: false }
);

/** One question of a CRM list's filters, and a group of them joined by ALL or ANY. */
const crmRuleSchema = new Schema(
  {
    field: { type: String, required: true },
    op: { type: String, required: true },
    value: { type: String, default: null },
    values: { type: [String], default: [] },
  },
  { _id: false }
);

const crmGroupSchema = new Schema(
  {
    match: { type: String, enum: RULE_MATCHES, default: 'ALL' },
    rules: { type: [crmRuleSchema], default: [] },
  },
  { _id: false }
);

const audienceListSchema = new Schema<IAudienceList>(
  {
    /** Who it holds. Lists from before CRM audiences are IN_APP. */
    kind: { type: String, enum: AUDIENCE_KINDS, default: 'IN_APP', index: true },
    /** How its membership moves after it is saved. Never changed later. */
    mode: { type: String, enum: AUDIENCE_MODES, default: 'LIVE' },
    /** CRM only: the lead types it draws from, and its filters. */
    lead_types: { type: [String], enum: AUDIENCE_LEAD_TYPES, default: [] },
    crm_match: { type: String, enum: RULE_MATCHES, default: 'ALL' },
    crm_groups: { type: [crmGroupSchema], default: [] },
    /** FIXED: when its members were taken. GROWING: when new matches were last added. */
    members_synced_at: { type: Date, default: null },
    /** Contact mapping: when everybody in it was last looked up, and when somebody last read what that found. */
    contacts_checked_at: { type: Date, default: null },
    contacts_seen_at: { type: Date, default: null },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 500 },
    /** Who owns this list — a person's name, not an account. Free text so a
     * list can be assigned to someone who has no portal login. */
    owner: { type: String, required: true, trim: true, maxlength: 120 },
    /** The account behind `owner`, when it was picked from the portal-access
     * list. Null for a list imported or created before the picker existed. */
    owner_user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    /** The saved criteria, in the shared table-filter shape. */
    filters: { type: [audienceFilterSchema], default: [] },
    /** The free-text search saved with the filters. Whoever is in the list matches it as well. */
    search: { type: String, default: '', trim: true, maxlength: LIMITS.text },
    /** People added to this list by hand, on top of whoever the criteria match. */
    manual_user_ids: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    /** People taken out of this list by hand. Held as a set rather than a row
     * delete because the criteria re-run on every read: somebody removed for
     * matching them would simply be back on the next one. Subtracted AFTER the
     * union, so it removes a hand-picked person too. */
    excluded_user_ids: { type: [Schema.Types.ObjectId], ref: 'User', default: [] },
    /** The signed-in user who created it (audit; `owner` is editable copy). */
    created_by: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

audienceListSchema.index({ name: 1 });
audienceListSchema.index({ created_at: -1 });

export const AudienceListModel = model<IAudienceList>('AudienceList', audienceListSchema);
