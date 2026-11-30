import { Schema, model, type Document } from 'mongoose';

/**
 * What a WhatsApp message costs, by the category Meta bills on.
 *
 * The rate is per MESSAGE, not per conversation, because that is the unit a
 * campaign send produces and the only unit this system can count. Marketing
 * edits these at runtime — a rate change is a commercial decision, never a
 * deploy.
 */

/** The template categories WhatsApp prices separately. */
export const WA_TEMPLATE_CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION', 'SERVICE'] as const;
export type WaTemplateCategory = (typeof WA_TEMPLATE_CATEGORIES)[number];

export interface IWaPricing extends Document {
  singleton_key: string;
  marketing_per_msg: number;
  utility_per_msg: number;
  authentication_per_msg: number;
  service_per_msg: number;
  /** Charged on top of Meta's rate for every paid message. 0 when nothing is. */
  platform_fee_per_msg: number;
  /** Tax on what a campaign costs, for its estimate. */
  tax_percent: number;
  /** When the rates were last changed, and whether they were read from AiSensy or typed. */
  rates_updated_at: Date | null;
  rates_source: 'MANUAL' | 'AISENSY';
  currency_symbol: string;
  /** The most marketing WhatsApp messages one number may get in 7 days,
   * campaigns and automatic marketing scenarios together. 0 is no cap. */
  marketing_weekly_cap: number;
}

const waPricingSchema = new Schema<IWaPricing>(
  {
    singleton_key: { type: String, unique: true, default: 'whatsapp' },
    // The published Indian rate card at the time this was built. A default is
    // not the rule: whatever Marketing saves wins from then on.
    marketing_per_msg: { type: Number, default: 1.09, min: 0 },
    utility_per_msg: { type: Number, default: 0.145, min: 0 },
    authentication_per_msg: { type: Number, default: 0, min: 0 },
    // Service conversations are free — kept as a field anyway so a rate that
    // stops being free is a settings edit rather than a migration.
    service_per_msg: { type: Number, default: 0, min: 0 },
    platform_fee_per_msg: { type: Number, default: 0, min: 0 },
    tax_percent: { type: Number, default: 0, min: 0, max: 100 },
    rates_updated_at: { type: Date, default: null },
    rates_source: { type: String, enum: ['MANUAL', 'AISENSY'], default: 'MANUAL' },
    currency_symbol: { type: String, default: '₹' },
    // Off until Marketing sets it: a cap is a policy somebody decides, not
    // something a deploy should start doing to live campaigns.
    marketing_weekly_cap: { type: Number, default: 0, min: 0, max: 50 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const WaPricingModel = model<IWaPricing>('MarketingWaPricing', waPricingSchema);

export async function getWaPricing(): Promise<IWaPricing> {
  const existing = await WaPricingModel.findOne({ singleton_key: 'whatsapp' });
  if (existing) return existing;
  return WaPricingModel.create({ singleton_key: 'whatsapp' });
}

const RATE_FIELD: Record<WaTemplateCategory, keyof IWaPricing> = {
  MARKETING: 'marketing_per_msg',
  UTILITY: 'utility_per_msg',
  AUTHENTICATION: 'authentication_per_msg',
  SERVICE: 'service_per_msg',
};

const KNOWN = new Set<string>(WA_TEMPLATE_CATEGORIES);

/** AiSensy's category string, as one of the four we price — or null when it is
 * something else (or the Project API never told us). */
export function toTemplateCategory(raw: unknown): WaTemplateCategory | null {
  const value = String(raw ?? '').trim().toUpperCase();
  return KNOWN.has(value) ? (value as WaTemplateCategory) : null;
}

/** The per-message rate for a category. An unknown category costs nothing —
 * a number nobody configured must never become a bill nobody expected. */
export function ratePerMessage(pricing: IWaPricing, rawCategory: unknown): number {
  const category = toTemplateCategory(rawCategory);
  if (!category) return 0;
  const rate = Number(pricing[RATE_FIELD[category]] ?? 0);
  // What is charged on top is charged on paid messages; a free kind stays free.
  return rate > 0 ? Math.round((rate + Number(pricing.platform_fee_per_msg)) * 10_000) / 10_000 : 0;
}
