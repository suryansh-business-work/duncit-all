import { Schema } from 'mongoose';

const onboardedPartnerSchema = new Schema(
  {
    type: { type: String, enum: ['HOST', 'VENUE', 'COMMUNITY'], required: true },
    partner_id: { type: String, required: true },
    user_id: { type: String, default: null },
    completed_at: { type: Date, required: true },
    linked_at: { type: Date, required: true },
  },
  { _id: false }
);

/**
 * The Duncit partner this lead became, written when its onboarding finishes
 * (crm/strategic). Absent on every other lead, so no migration.
 */
export const onboardedPartnerField = {
  onboarded_partner: { type: onboardedPartnerSchema, default: undefined },
};

/** One lead per partner: a repeated or concurrent completion meets this index instead of making a second lead. */
export const indexOnboardedPartner = (schema: Schema) =>
  schema.index({ 'onboarded_partner.partner_id': 1 }, { unique: true, partialFilterExpression: { 'onboarded_partner.partner_id': { $type: 'string' } } });
