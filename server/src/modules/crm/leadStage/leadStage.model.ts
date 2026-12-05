import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { CRM_LEAD_ENTITY_TYPES } from '@modules/crm/crm/crm.constants';
import { STAGE_LIMITS, STAGE_OUTCOMES, STAGE_PHASES, STAGE_TONES } from './leadStage.rules';

/**
 * One stage of a lead type's pipeline. A lead's `lead_status` holds the stage's
 * `name` (the value the forms have always stored), so renaming a stage moves
 * the leads in it, each move in its own history (leadStage.save.ts).
 */
const leadStageSchema = new Schema(
  {
    entity_type: { type: String, enum: CRM_LEAD_ENTITY_TYPES, required: true },
    name: { type: String, required: true, trim: true, maxlength: STAGE_LIMITS.name },
    /** stageKey(name): what uniqueness is checked on, so "follow-up" cannot sit beside "Follow-up". */
    name_key: { type: String, required: true },
    description: { type: String, default: '', maxlength: STAGE_LIMITS.description },
    exit_criteria: { type: String, default: '', maxlength: STAGE_LIMITS.exitCriteria },
    tone: { type: String, enum: STAGE_TONES, required: true },
    phase: { type: String, enum: STAGE_PHASES, required: true },
    outcome: { type: String, enum: STAGE_OUTCOMES, required: true },
    probability: { type: Number, min: 0, max: 100, default: 0 },
    target_days: { type: Number, min: 1, max: STAGE_LIMITS.maxTargetDays, default: null },
    sort_order: { type: Number, required: true },
  },
  { collection: 'crm_lead_stages', timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

leadStageSchema.index({ entity_type: 1, name_key: 1 }, { unique: true });
leadStageSchema.index({ entity_type: 1, sort_order: 1 });

export type LeadStageDoc = InferSchemaType<typeof leadStageSchema> & { _id: Types.ObjectId };
export const LeadStageModel = model('CrmLeadStage', leadStageSchema);
