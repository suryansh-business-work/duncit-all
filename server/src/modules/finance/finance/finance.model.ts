import { Schema, model, type ClientSession, type Document } from 'mongoose';
import {
  VENUE_FOOD_GST_PCT_MAX,
  VENUE_FOOD_TAX_DEFAULTS,
  VENUE_FOOD_TAX_MODES,
} from '@modules/venues/venue/venue.constants';
import type { VenueFoodTaxMode } from '@modules/venues/venue/venue.model';
import { isDuplicateKeyError } from '@utils/mongo-error';
import {
  GST_DEFAULT_SHOP_RATES,
  GST_DEFAULT_SLABS,
  GST_DEFAULT_SPECIFIED_PREMISES,
  GST_TYPE_DEFAULT_RATES,
  GST_TYPE_KEYS,
  type IGstCategoryRate,
  type IGstSetup,
  type IGstTypeRate,
} from './gstDefaults';
import { taxDeductionSettingsSchema, type ITaxDeductionSettings } from './taxDeduction.model';

export interface IFinanceSettings extends Document {
  singleton_key: string;
  platform_fee_pct: number;
  gst_pct: number;
  // Global "Default Deductions" — commission fallbacks used at settlement when
  // a host / venue / product has no per-entity override. Engine v2: the venue's
  // money is its booked slot price and the host keeps the pool remainder, so
  // the *_share_pct fields are legacy/dormant (kept for stored data only).
  default_host_share_pct: number;
  default_host_commission_pct: number;
  /** Commission on a pod at the host's own venue (venues/hostVenue). Null = own-venue pods are not offered. */
  default_own_venue_commission_pct?: number | null;
  /** When already-onboarded hosts were given their own-venue rate; see hostVenue.rates.migration. */
  own_venue_rates_backfilled_at?: Date | null;
  default_venue_share_pct: number;
  default_venue_commission_pct: number;
  // Venue-offer pricing defaults (finance/pricingInclusion): an amount offered
  // for a venue already includes the venue's GST / Duncit's venue commission.
  // A venue's or host's own switch wins; true for both since 2026-11-29.
  venue_gst_inclusive: boolean;
  venue_commission_inclusive: boolean;
  default_product_commission_pct: number;
  // Club-admin cut % (0–10) taken off every pod's pool after GST + platform fee,
  // before the venue/host split — counts as Duncit revenue (disbursed later).
  default_club_admin_pct: number;
  // % kept from a member's refund when they back out of a paid pod (0 = full
  // refund). Config only for now — applied by the refund flow (built later).
  default_backout_deduction_pct: number;
  // Payout cycles — when approved venue/host payouts are disbursed. IMMEDIATE
  // releases on approval; WEEKLY runs on payout_day_of_week; MONTH_END at the
  // month's last day. payout_time is the HH:mm the batch runs.
  venue_payout_mode: string;
  host_payout_mode: string;
  payout_day_of_week: number;
  payout_time: string;
  /**
   * Working days a refund takes to reach the customer, as quoted to them.
   *
   * It is a setting rather than a constant because it is a promise made in
   * writing: every cancellation message says "credited within N working days",
   * and the number depends on the gateway and the bank, not on us. The three
   * WhatsApp cancellation templates read it as their last placeholder, and a
   * blank there fails the whole send.
   */
  refund_processing_days: number;
  currency_symbol: string;
  invoice_prefix: string;
  invoice_counter: number;
  dummy_mode: boolean;
  business_name: string;
  business_address: string;
  business_gstin: string;
  /** Duncit's registered legal name and TAN (Finance › GST & tax). Empty until entered. */
  business_legal_name: string;
  business_tan: string;
  /** Hold the pod shop as view only until GSTIN and TAN are on file (finance/podShopOrdering). Off by default. */
  pod_shop_needs_tax_ids?: boolean;
  /** The per-payment-type GST rates (finance/gstRates); every switch off by default. */
  gst_setup?: IGstSetup;
  /** TDS and TCS on partner payouts (finance/taxDeduction.model); both switches off by default. */
  tax_deductions?: ITaxDeductionSettings;
  // Whether Duncit is GST-registered (finance/gstRegistration). Off = no GST is
  // charged on any bill. null on a document saved before the switch existed:
  // it reads ON when it already charges GST or holds a valid GSTIN, so no
  // deploy changes a bill on its own.
  gst_registered?: boolean | null;
  // Invoice / ticket branding — all configurable from the Finance portal's
  // Invoice Management page; never hardcode these in the PDF generators.
  invoice_label: string;
  invoice_support_email: string;
  invoice_support_phone: string;
  invoice_footer_note: string;
  invoice_terms: string;
  invoice_logo_url: string;
  // Per-party invoice templates sent on pod completion (label/terms/footer/note),
  // configured in Finance → Invoices. Business identity (above) is shared.
  invoice_templates: IInvoiceTemplates;
  // Role-wise minimum withdrawal amounts (Finance → Withdrawals → Withdrawal
  // Settings). One independently editable floor per withdrawer role.
  min_withdrawal: IMinWithdrawal;
  // Venue food orders (Finance → Food Menu Defaults): whether menu prices hold
  // GST or have it added, and at what percent — for every venue that does not
  // set its own. The money is the venue's, not Duncit's; this only decides how
  // its bill is split and printed.
  food_tax_mode: VenueFoodTaxMode;
  food_gst_pct: number;
  created_at: Date;
  updated_at: Date;
}

/** The refund window quoted to customers when nothing else was saved — the
 * value every cancellation message has always used. */
export const DEFAULT_REFUND_PROCESSING_DAYS = 7;
export const REFUND_PROCESSING_DAYS_RANGE = { min: 1, max: 60 } as const;

/**
 * The saved refund window, or the shipped one when the row holds none.
 *
 * A mongoose read fills a MISSING path from its default but leaves a stored
 * `null` alone, and the GraphQL field is non-nullable — so the reader states
 * the fallback rather than trusting the row.
 */
export function refundProcessingDaysOf(doc: { refund_processing_days?: number | null } | null | undefined): number {
  const days = doc?.refund_processing_days;
  return typeof days === 'number' && Number.isFinite(days) ? days : DEFAULT_REFUND_PROCESSING_DAYS;
}

/** The four capacities someone can withdraw earnings in. */
export type WithdrawerRole = 'HOST' | 'VENUE_OWNER' | 'ECOMM_MANAGER' | 'CLUB_ADMIN';

export const WITHDRAWER_ROLES: WithdrawerRole[] = ['HOST', 'VENUE_OWNER', 'ECOMM_MANAGER', 'CLUB_ADMIN'];

/** Every role's floor starts at this, and a role with no stored value reads it. */
export const DEFAULT_MIN_WITHDRAWAL = 1000;

export interface IMinWithdrawal {
  host: number;
  venue_owner: number;
  ecomm_manager: number;
  club_admin: number;
}

export type MinWithdrawalField = keyof IMinWithdrawal;

/** Role key -> its field on the min_withdrawal sub-document. */
export const MIN_WITHDRAWAL_FIELD: Record<WithdrawerRole, MinWithdrawalField> = {
  HOST: 'host',
  VENUE_OWNER: 'venue_owner',
  ECOMM_MANAGER: 'ecomm_manager',
  CLUB_ADMIN: 'club_admin',
};

export interface IPartyInvoiceTemplate {
  label: string;
  terms: string;
  footer: string;
  note: string;
}

export interface IInvoiceTemplates {
  venue: IPartyInvoiceTemplate;
  host: IPartyInvoiceTemplate;
  product: IPartyInvoiceTemplate;
}

export const INVOICE_TEMPLATE_KINDS = ['venue', 'host', 'product'] as const;
export type InvoiceTemplateKind = (typeof INVOICE_TEMPLATE_KINDS)[number];

const INVOICE_FOOTER = 'This is a computer-generated document and does not require a signature.';

/**
 * What a party template is created with — and what a READ falls back to.
 *
 * Mongoose applies these when it builds the subdocument, but a `$set` of a
 * nested path does not: it writes exactly the object given. A partial save
 * therefore leaves a stored template missing fields, and every field of
 * `PartyInvoiceTemplate` is non-nullable to GraphQL. Shared with the resolver
 * so the fallback there is these same values rather than a second copy.
 */
export const INVOICE_TEMPLATE_DEFAULTS: Record<InvoiceTemplateKind, IPartyInvoiceTemplate> = {
  venue: { label: 'VENUE PAYOUT INVOICE', terms: '', footer: INVOICE_FOOTER, note: '' },
  host: { label: 'HOST PAYOUT INVOICE', terms: '', footer: INVOICE_FOOTER, note: '' },
  product: { label: 'PRODUCT INVOICE', terms: '', footer: INVOICE_FOOTER, note: '' },
};

/**
 * One party's template with every field present, whatever the stored row is
 * missing. Rows damaged by the partial-save bug (a `$set` of the whole
 * subdocument dropped the fields the caller did not send) stay in the database
 * after that fix, so BOTH readers — the GraphQL settings payload and the payout
 * PDF, whose title is `label` — go through here rather than trusting the row.
 */
export const partyTemplateOf = (
  settings: { invoice_templates?: Partial<Record<InvoiceTemplateKind, Partial<IPartyInvoiceTemplate>>> },
  kind: InvoiceTemplateKind
): IPartyInvoiceTemplate => {
  const stored = settings.invoice_templates?.[kind] ?? {};
  const fallback = INVOICE_TEMPLATE_DEFAULTS[kind];
  return {
    label: stored.label ?? fallback.label,
    terms: stored.terms ?? fallback.terms,
    footer: stored.footer ?? fallback.footer,
    note: stored.note ?? fallback.note,
  };
};

const partyTemplate = (defaults: IPartyInvoiceTemplate) =>
  new Schema<IPartyInvoiceTemplate>(
    {
      label: { type: String, default: defaults.label, trim: true, maxlength: 80 },
      terms: { type: String, default: defaults.terms, trim: true, maxlength: 2000 },
      footer: { type: String, default: defaults.footer, trim: true, maxlength: 500 },
      note: { type: String, default: defaults.note, trim: true, maxlength: 500 },
    },
    { _id: false }
  );

const invoiceTemplatesSchema = new Schema<IInvoiceTemplates>(
  {
    venue: { type: partyTemplate(INVOICE_TEMPLATE_DEFAULTS.venue), default: () => ({}) },
    host: { type: partyTemplate(INVOICE_TEMPLATE_DEFAULTS.host), default: () => ({}) },
    product: { type: partyTemplate(INVOICE_TEMPLATE_DEFAULTS.product), default: () => ({}) },
  },
  { _id: false }
);

const minWithdrawalSchema = new Schema<IMinWithdrawal>(
  {
    host: { type: Number, default: DEFAULT_MIN_WITHDRAWAL, min: 0 },
    venue_owner: { type: Number, default: DEFAULT_MIN_WITHDRAWAL, min: 0 },
    ecomm_manager: { type: Number, default: DEFAULT_MIN_WITHDRAWAL, min: 0 },
    club_admin: { type: Number, default: DEFAULT_MIN_WITHDRAWAL, min: 0 },
  },
  { _id: false }
);

const gstTypeSchema = (rate: number) =>
  new Schema<IGstTypeRate>(
    { enabled: { type: Boolean, default: false }, rate: { type: Number, default: rate, min: 0, max: 50 } },
    { _id: false }
  );

const gstCategorySchema = new Schema<IGstCategoryRate>(
  {
    category_id: { type: String, default: '' },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    code: { type: String, default: '', trim: true, maxlength: 8 },
    rate: { type: Number, required: true, min: 0, max: 50 },
  },
  { _id: false }
);

const gstSetupSchema = new Schema<IGstSetup>(
  {
    types: {
      type: new Schema(
        Object.fromEntries(
          GST_TYPE_KEYS.map((key) => [key, { type: gstTypeSchema(GST_TYPE_DEFAULT_RATES[key]), default: () => ({}) }])
        ),
        { _id: false }
      ),
      default: () => ({}),
    },
    event_rates: { type: [gstCategorySchema], default: () => [] },
    shop_rates: { type: [gstCategorySchema], default: () => GST_DEFAULT_SHOP_RATES.map((row) => ({ ...row })) },
    valid_slabs: { type: [Number], default: () => [...GST_DEFAULT_SLABS] },
    commission_sac: { type: String, default: '', trim: true, maxlength: 8 },
    commission_gst_on_top: { type: Boolean, default: false },
    specified_premises: {
      type: new Schema(
        {
          tariff_threshold: { type: Number, default: GST_DEFAULT_SPECIFIED_PREMISES.tariff_threshold, min: 0 },
          restaurant_rate: {
            type: Number,
            default: GST_DEFAULT_SPECIFIED_PREMISES.restaurant_rate,
            min: 0,
            max: VENUE_FOOD_GST_PCT_MAX,
          },
        },
        { _id: false }
      ),
      default: () => ({}),
    },
  },
  { _id: false }
);

const financeSettingsSchema = new Schema<IFinanceSettings>(
  {
    singleton_key: { type: String, required: true, unique: true, default: 'finance' },
    platform_fee_pct: { type: Number, default: 5, min: 0, max: 50 },
    gst_pct: { type: Number, default: 18, min: 0, max: 50 },
    default_host_share_pct: { type: Number, default: 60, min: 0, max: 100 },
    default_host_commission_pct: { type: Number, default: 10, min: 0, max: 100 },
    default_own_venue_commission_pct: { type: Number, default: null, min: 0, max: 100 },
    own_venue_rates_backfilled_at: { type: Date, default: null },
    default_venue_share_pct: { type: Number, default: 90, min: 0, max: 100 },
    default_venue_commission_pct: { type: Number, default: 10, min: 0, max: 100 },
    venue_gst_inclusive: { type: Boolean, default: true },
    venue_commission_inclusive: { type: Boolean, default: true },
    default_product_commission_pct: { type: Number, default: 5, min: 0, max: 100 },
    default_club_admin_pct: { type: Number, default: 3, min: 0, max: 10 },
    default_backout_deduction_pct: { type: Number, default: 0, min: 0, max: 100 },
    venue_payout_mode: { type: String, enum: ['IMMEDIATE', 'WEEKLY', 'MONTH_END'], default: 'IMMEDIATE' },
    host_payout_mode: { type: String, enum: ['IMMEDIATE', 'WEEKLY', 'MONTH_END'], default: 'IMMEDIATE' },
    payout_day_of_week: { type: Number, default: 1, min: 0, max: 6 },
    payout_time: { type: String, default: '18:00' },
    refund_processing_days: {
      type: Number,
      default: DEFAULT_REFUND_PROCESSING_DAYS,
      min: REFUND_PROCESSING_DAYS_RANGE.min,
      max: REFUND_PROCESSING_DAYS_RANGE.max,
    },
    currency_symbol: { type: String, default: '₹' },
    invoice_prefix: { type: String, default: 'DUN' },
    invoice_counter: { type: Number, default: 0 },
    dummy_mode: { type: Boolean, default: true },
    business_name: { type: String, default: 'Duncit' },
    business_address: { type: String, default: '' },
    business_gstin: { type: String, default: '' },
    gst_registered: { type: Boolean, default: null },
    business_legal_name: { type: String, default: '', trim: true, maxlength: 200 },
    business_tan: { type: String, default: '' },
    pod_shop_needs_tax_ids: { type: Boolean, default: false },
    gst_setup: { type: gstSetupSchema, default: () => ({}) },
    tax_deductions: { type: taxDeductionSettingsSchema, default: () => ({}) },
    invoice_label: { type: String, default: 'TAX INVOICE' },
    invoice_support_email: { type: String, default: '' },
    invoice_support_phone: { type: String, default: '' },
    invoice_footer_note: {
      type: String,
      default: 'This is a computer-generated invoice and does not require a signature.',
    },
    invoice_terms: { type: String, default: '' },
    invoice_logo_url: { type: String, default: '' },
    invoice_templates: { type: invoiceTemplatesSchema, default: () => ({}) },
    min_withdrawal: { type: minWithdrawalSchema, default: () => ({}) },
    food_tax_mode: { type: String, enum: VENUE_FOOD_TAX_MODES, default: VENUE_FOOD_TAX_DEFAULTS.tax_mode },
    food_gst_pct: { type: Number, default: VENUE_FOOD_TAX_DEFAULTS.gst_pct, min: 0, max: VENUE_FOOD_GST_PCT_MAX },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

export const FinanceSettingsModel = model<IFinanceSettings>('FinanceSettings', financeSettingsSchema);

export async function getFinanceSettings(): Promise<IFinanceSettings> {
  const doc = await FinanceSettingsModel.findOne({ singleton_key: 'finance' });
  if (doc) return doc;
  // First read on a fresh database: two callers racing a plain create hit the
  // unique singleton index (E11000). Upsert instead, and a racer that still
  // loses reads the row the winner wrote.
  try {
    const created = await FinanceSettingsModel.findOneAndUpdate(
      { singleton_key: 'finance' },
      { $setOnInsert: { singleton_key: 'finance' } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    if (created) return created;
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }
  const existing = await FinanceSettingsModel.findOne({ singleton_key: 'finance' });
  if (!existing) throw new Error('Finance settings could not be created');
  return existing;
}

/**
 * The four role-wise minimum withdrawal amounts, every one guaranteed present.
 * Settings documents written before this feature have no `min_withdrawal`, so
 * each field falls back to DEFAULT_MIN_WITHDRAWAL rather than reading 0 — a
 * missing setting must never mean "no floor".
 */
export async function getMinWithdrawals(): Promise<IMinWithdrawal> {
  const doc = await getFinanceSettings();
  const stored = doc.min_withdrawal;
  return {
    host: stored?.host ?? DEFAULT_MIN_WITHDRAWAL,
    venue_owner: stored?.venue_owner ?? DEFAULT_MIN_WITHDRAWAL,
    ecomm_manager: stored?.ecomm_manager ?? DEFAULT_MIN_WITHDRAWAL,
    club_admin: stored?.club_admin ?? DEFAULT_MIN_WITHDRAWAL,
  };
}

/**
 * Patch the role-wise minimums. Each supplied role is written as its OWN dotted
 * `$set` path (`min_withdrawal.host`) — `$set`ting the whole sub-document would
 * replace it, so saving one role's floor would silently reset the other three
 * to their defaults. Roles absent from the patch are left exactly as they are.
 */
export async function setMinWithdrawals(patch: Partial<IMinWithdrawal>): Promise<IMinWithdrawal> {
  await getFinanceSettings(); // singleton must exist before a dotted $set
  const set: Record<string, number> = {};
  for (const field of Object.values(MIN_WITHDRAWAL_FIELD)) {
    const value = patch[field];
    if (typeof value === 'number') set[`min_withdrawal.${field}`] = value;
  }
  if (Object.keys(set).length > 0) {
    await FinanceSettingsModel.updateOne({ singleton_key: 'finance' }, { $set: set });
  }
  return getMinWithdrawals();
}

/**
 * The next invoice number, allocated atomically.
 *
 * Takes the caller's transaction session when there is one, so a number handed
 * to a booking that then rolls back is rolled back with it — otherwise the
 * counter would step for an invoice nobody ever receives.
 */
export async function nextInvoiceNumber(session?: ClientSession): Promise<string> {
  const doc = await FinanceSettingsModel.findOneAndUpdate(
    { singleton_key: 'finance' },
    { $inc: { invoice_counter: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true, session }
  );
  const fy = (() => {
    const d = new Date();
    const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
    return `${String(y).slice(-2)}${String(y + 1).slice(-2)}`;
  })();
  const num = String(doc.invoice_counter).padStart(6, '0');
  return `${doc.invoice_prefix}/${fy}/${num}`;
}
