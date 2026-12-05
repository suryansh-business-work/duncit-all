import { Schema, model, models, type InferSchemaType, type Model, type Types } from 'mongoose';

/**
 * One extra AiSensy WhatsApp number.
 *
 * AiSensy gives every WhatsApp number its own project, and every project its own
 * credentials: a Project ID + Project API key for the Project API (templates,
 * campaigns, session messages) and a campaign API key for template sends. The
 * FIRST number is not stored here — it is the AiSensy entry in Tech › Environment,
 * listed under the key `default`, so everything written before several numbers
 * existed keeps working unchanged. A row here is every number after it.
 *
 * Both keys are sealed at rest (social.tokens sealToken) and never leave the
 * server: the API answers only whether each one is set.
 */
const aisensyAccountSchema = new Schema(
  {
    /** Stable id the flows, runs and webhook URL name the number by. Never `default`. */
    key: { type: String, required: true, unique: true, trim: true, maxlength: 40 },
    label: { type: String, required: true, trim: true, maxlength: 60 },
    /** The WhatsApp number, country code + digits — shown, never used to route. */
    phone: { type: String, default: '', trim: true, maxlength: 15 },
    /** The 24-hex project id from the AiSensy dashboard URL. Not a secret. */
    project_id: { type: String, default: '', trim: true, maxlength: 24 },
    project_api_key: { type: String, default: '' },
    api_key: { type: String, default: '' },
    created_by: { type: String, default: '' },
    updated_by: { type: String, default: '' },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'aisensy_accounts' }
);

export type AisensyAccountDoc = InferSchemaType<typeof aisensyAccountSchema> & {
  _id: Types.ObjectId;
  created_at: Date;
  updated_at: Date;
};

export const AisensyAccountModel: Model<AisensyAccountDoc> =
  (models.AisensyAccount as Model<AisensyAccountDoc> | undefined) ?? model<AisensyAccountDoc>('AisensyAccount', aisensyAccountSchema);
