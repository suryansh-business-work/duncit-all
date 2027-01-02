import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import {
  FinanceSettingsModel,
  getFinanceSettings,
  INVOICE_TEMPLATE_KINDS,
  partyTemplateOf,
  REFUND_PROCESSING_DAYS_RANGE,
  refundProcessingDaysOf,
  type IFinanceSettings,
} from './finance.model';
import { getFoodTaxDefaults, updateFoodTaxDefaults } from './foodTaxDefaults';
import {
  assertBusinessGstin,
  effectiveGstPct,
  getGstRegistration,
  isGstRegistered,
  updateGstRegistration,
} from './gstRegistration';
import { getGstSetup, updateGstSetup, type GstSetupInput } from './gstSetup';
import { productGstRates } from './gstRates';
import { logs } from '@observability/log';
import { requireOwnVenueCommission } from '@modules/venues/hostVenue/hostVenue.rates';
import { getPodShopOrdering } from './podShopOrdering';
import { paymentReleaseService } from './paymentRelease.service';
import { paymentReleaseGroupService } from './paymentReleaseGroup.service';
import { computePodSettlement, venueUsageOf } from './settlement.service';
import { breakdownService } from './breakdown.service';
import { inclusionDefaults, inclusionOut, inclusionPatch, pricingInclusionStaffOnly, type InclusionOverride } from './pricingInclusion';
import { podCancellationService, type PodCancelKind } from './podCancellation.service';
import { isRazorpayConfigured } from '@modules/finance/payment/razorpay.gateway';
import { PodModel } from '@modules/pods/pod/pod.model';
import { UserModel } from '@modules/access/user/user.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { userAuditService } from '@modules/access/userAudit/userAudit.service';
import type { AuthUser, GraphQLContext } from '@context';
import { FINANCE_READER, hasRole, requireRole, requireAuth } from '@middleware/rbac';
import type { TableQueryInput } from '@utils/table-query';
import {
  assertPlatformFinanceWrite,
  assertPodFinanceScope,
  assertUserFinanceScope,
} from '../financeScope';
import { financeTargets } from '../financeScope.targets';
import { commissionSet, commissionWrite } from './commissionOverride';
import { commissionGstTermsOf, commissionInvoiceFile } from './commissionInvoice.service';

const ADMIN_RW = ['SUPER_ADMIN', 'CITY_ADMIN', 'FINANCE_MANAGER'];
const ADMIN_POD = ['SUPER_ADMIN', 'CITY_ADMIN', 'ZONAL_ADMIN', 'FINANCE_MANAGER'];
// The Finance console's reads — the analyst seat reads them, never writes.
const FINANCE_READ = [...ADMIN_RW, FINANCE_READER];
const POD_BREAKDOWN_READ = new Set<string>([...ADMIN_POD, FINANCE_READER]);
// Everyone who can open Review Host or Review Venue in the Onboarding console
// reads the global default those commission fields seed from — the same role
// set host.resolver guards the review mutations with, plus finance itself.
const COMMISSION_DEFAULT_READ = [...ADMIN_RW, 'ZONAL_ADMIN', 'ONBOARDING_MANAGER'];
// A host's venue-offer pricing switches: whoever sets a host's commission
// (setHostDeductions), and the host themself for their own.
const HOST_PRICING_STAFF = [...ADMIN_RW, 'ONBOARDING_MANAGER'];
const HOST_SELF = ['HOST'];
// Consoles that price a venue before it is live.
const PREVIEW_STAFF = [...ADMIN_POD, 'ONBOARDING_MANAGER'];

/**
 * A preview shows the venue's own commission, so it is answered only for a venue
 * the caller may price: their own, one they already host at, or any live venue
 * hosts can book. Staff preview any.
 */
async function assertPreviewVenue(user: AuthUser, venueId?: string | null): Promise<void> {
  if (!venueId || !Types.ObjectId.isValid(venueId) || hasRole(user, PREVIEW_STAFF)) return;
  const venue = await VenueModel.findById(venueId).select('owner_user_id status is_active').lean();
  const bookable = venue?.status === 'APPROVED' && venue.is_active !== false;
  if (bookable || String(venue?.owner_user_id) === user.id) return;
  const hostsThere = await PodModel.exists({ venue_id: venueId, pod_hosts_id: user.id });
  if (!hostsThere) throw new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } });
}

async function assertPodActor(ctx: GraphQLContext, podId: string) {
  const user = requireAuth(ctx);
  const isAdmin = (user.roles ?? []).some((r) => ADMIN_POD.includes(r));
  const pod = await PodModel.findById(podId).select('pod_hosts_id');
  if (!pod) throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });
  const isHost = (pod.pod_hosts_id ?? []).some((id: any) => String(id) === user.id);
  if (!isHost && !isAdmin) {
    throw new GraphQLError('Only a host of this pod can do that', { extensions: { code: 'FORBIDDEN' } });
  }
  return { user, isAdmin, isHost };
}

const toPub = (d: IFinanceSettings) => ({
  platform_fee_pct: d.platform_fee_pct,
  gst_pct: d.gst_pct,
  default_host_share_pct: d.default_host_share_pct,
  default_host_commission_pct: d.default_host_commission_pct,
  default_own_venue_commission_pct: d.default_own_venue_commission_pct ?? null,
  default_venue_share_pct: d.default_venue_share_pct,
  default_venue_commission_pct: d.default_venue_commission_pct,
  // A settings document written before the switches reads Inclusive.
  venue_gst_inclusive: inclusionDefaults(d).gst_inclusive,
  venue_commission_inclusive: inclusionDefaults(d).commission_inclusive,
  default_product_commission_pct: d.default_product_commission_pct,
  default_club_admin_pct: d.default_club_admin_pct,
  default_backout_deduction_pct: d.default_backout_deduction_pct,
  venue_payout_mode: d.venue_payout_mode,
  host_payout_mode: d.host_payout_mode,
  payout_day_of_week: d.payout_day_of_week,
  payout_time: d.payout_time,
  // Declared Int! in the SDL but never returned here, so every read that
  // selected it died with "Cannot return null for non-nullable field".
  refund_processing_days: refundProcessingDaysOf(d),
  currency_symbol: d.currency_symbol,
  invoice_prefix: d.invoice_prefix,
  dummy_mode: d.dummy_mode,
  business_name: d.business_name,
  business_address: d.business_address,
  business_gstin: d.business_gstin,
  invoice_label: d.invoice_label,
  invoice_support_email: d.invoice_support_email,
  invoice_support_phone: d.invoice_support_phone,
  invoice_footer_note: d.invoice_footer_note,
  invoice_terms: d.invoice_terms,
  invoice_logo_url: d.invoice_logo_url,
  invoice_templates: {
    venue: partyTemplateOf(d, 'venue'),
    host: partyTemplateOf(d, 'host'),
    product: partyTemplateOf(d, 'product'),
  },
  updated_at: d.updated_at.toISOString(),
});

const HOST_RATE_FIELDS = ['default_host_commission_pct', 'default_own_venue_commission_pct'] as const;

/** Who moved what Duncit takes from hosts, and from what to what. */
function logHostRateChange(actorUserId: string, before: IFinanceSettings, after: IFinanceSettings): void {
  const rates = (settings: IFinanceSettings) =>
    Object.fromEntries(HOST_RATE_FIELDS.map((field) => [field, settings[field] ?? null]));
  logs.server.info('finance', 'hostCommissionRates', {
    actor_user_id: actorUserId,
    before: rates(before),
    after: rates(after),
  });
}

function validatePctInputs(input: any) {
  if (input.platform_fee_pct !== undefined && (input.platform_fee_pct < 0 || input.platform_fee_pct > 50))
    throw new GraphQLError('platform_fee_pct must be between 0 and 50', { extensions: { code: 'BAD_USER_INPUT' } });
  if (input.gst_pct !== undefined && (input.gst_pct < 0 || input.gst_pct > 50))
    throw new GraphQLError('gst_pct must be between 0 and 50', { extensions: { code: 'BAD_USER_INPUT' } });
  const pctFields = [
    'default_host_share_pct',
    'default_host_commission_pct',
    'default_own_venue_commission_pct',
    'default_venue_share_pct',
    'default_venue_commission_pct',
    'default_product_commission_pct',
    'default_backout_deduction_pct',
  ];
  if (
    input.default_club_admin_pct !== undefined &&
    (input.default_club_admin_pct < 0 || input.default_club_admin_pct > 10)
  ) {
    throw new GraphQLError('default_club_admin_pct must be between 0 and 10', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  for (const field of pctFields) {
    const value = input[field];
    if (value !== undefined && (value < 0 || value > 100)) {
      throw new GraphQLError(`${field} must be between 0 and 100`, { extensions: { code: 'BAD_USER_INPUT' } });
    }
  }
}

function assertHostRate(field: string, pct: number | null | undefined): void {
  if (pct != null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) {
    throw new GraphQLError(`${field} must be between 0 and 100`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
}

/** The own-venue commission a preview is priced at; null for a Duncit venue. */
async function ownVenuePreviewRate(userId: string, ownVenue?: boolean | null, venueId?: string | null) {
  if (!ownVenue) return null;
  if (venueId) {
    throw new GraphQLError('A pod at an external venue has no Duncit venue', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return requireOwnVenueCommission(userId);
}

/**
 * The patch with every explicit `null` left out. Each input field is optional,
 * so null can only mean "not changing this" — written through, it would blank
 * a field the SDL promises is never null and break every later read.
 */
function withoutNulls<T extends object>(input: T): T {
  // Same keys minus the nulls — still the caller's shape, so T holds.
  return Object.fromEntries(Object.entries(input ?? {}).filter(([, value]) => value !== null)) as T;
}

function validateRefundDays(input: { refund_processing_days?: unknown }) {
  const days = input.refund_processing_days;
  if (days === undefined) return;
  const { min, max } = REFUND_PROCESSING_DAYS_RANGE;
  if (typeof days !== 'number' || !Number.isInteger(days) || days < min || days > max) {
    throw new GraphQLError(`refund_processing_days must be a whole number from ${min} to ${max}`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

function validatePayoutInputs(input: any) {
  validateRefundDays(input);
  if (
    input.payout_day_of_week !== undefined &&
    (input.payout_day_of_week < 0 || input.payout_day_of_week > 6)
  ) {
    throw new GraphQLError('payout_day_of_week must be between 0 and 6', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (input.payout_time !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.payout_time)) {
    throw new GraphQLError('payout_time must be in HH:mm format', { extensions: { code: 'BAD_USER_INPUT' } });
  }
}

/** CGST Rules rule 46(b): an invoice number is at most 16 characters, and `/2627/000001` is 12 of them. */
const INVOICE_PREFIX_MAX = 4;
/** `@duncit/regex` INVOICE_SERIAL_CHARS: what rule 46(b) lets an invoice number hold. */
const INVOICE_SERIAL_CHARS = /^[A-Za-z0-9/-]*$/;

/** A NEW prefix must keep invoice numbers within the rule; the one already saved stays usable. */
async function assertInvoicePrefix(prefix: string): Promise<void> {
  if (prefix.length <= INVOICE_PREFIX_MAX && INVOICE_SERIAL_CHARS.test(prefix)) return;
  if (prefix === (await getFinanceSettings()).invoice_prefix) return;
  throw new GraphQLError(
    `Use at most ${INVOICE_PREFIX_MAX} letters, numbers, hyphens or slashes for the invoice prefix (CGST Rules rule 46(b))`,
    { extensions: { code: 'BAD_USER_INPUT', field: 'invoice_prefix' } }
  );
}

/**
 * A GST rate sent through the general settings form, saved through the
 * registration's own checked and logged path. Registration stays as it is, and
 * an unchanged rate (a form sending every field back) writes nothing.
 */
async function changeGstPct(gstPct: number, gstin: string | undefined, actorId: string): Promise<void> {
  const current = await getGstRegistration();
  if (gstPct === current.gst_pct) return;
  await updateGstRegistration({ registered: current.registered, gstin, gst_pct: gstPct }, actorId);
}

export const financeResolvers = {
  // The multi-ticket discount was removed; app and portal versions still in use
  // select this non-null field, so it always answers 0.
  PodFinanceBreakdown: {
    ticket_discount_total: (): number => 0,
  },
  Query: {
    financeSettings: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      const doc = await getFinanceSettings();
      return toPub(doc);
    },
    defaultHostCommissionPct: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, COMMISSION_DEFAULT_READ);
      const doc = await getFinanceSettings();
      return doc.default_host_commission_pct;
    },
    defaultOwnVenueCommissionPct: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, COMMISSION_DEFAULT_READ);
      const doc = await getFinanceSettings();
      return doc.default_own_venue_commission_pct ?? null;
    },
    defaultVenueCommissionPct: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, COMMISSION_DEFAULT_READ);
      const doc = await getFinanceSettings();
      return doc.default_venue_commission_pct;
    },
    venuePricingInclusionDefaults: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return inclusionDefaults(await getFinanceSettings());
    },
    myVenuePricingInclusion: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireRole(ctx, HOST_SELF);
      const doc = await UserModel.findById(user.id)
        .select('finance.venue_gst_inclusive finance.venue_commission_inclusive')
        .lean<{ finance?: InclusionOverride | null }>();
      return inclusionOut(doc?.finance);
    },
    defaultClubAdminCommissionPct: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, COMMISSION_DEFAULT_READ);
      const doc = await getFinanceSettings();
      return doc.default_club_admin_pct;
    },
    defaultProductCommissionPct: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, COMMISSION_DEFAULT_READ);
      const doc = await getFinanceSettings();
      return doc.default_product_commission_pct;
    },
    foodTaxDefaults: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return getFoodTaxDefaults();
    },
    gstRegistration: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return getGstRegistration();
    },
    gstSetup: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return getGstSetup();
    },
    podShopOrdering: async () => getPodShopOrdering(),
    publicFinanceSettings: async () => {
      const doc = await getFinanceSettings();
      return {
        platform_fee_pct: doc.platform_fee_pct,
        // What a bill is charged at now: 0 while Duncit is not GST-registered,
        // so every client, older app versions too, previews what the server charges.
        gst_pct: effectiveGstPct(doc),
        gst_registered: isGstRegistered(doc),
        default_backout_deduction_pct: doc.default_backout_deduction_pct ?? 0,
        refund_processing_days: refundProcessingDaysOf(doc),
        currency_symbol: doc.currency_symbol,
        dummy_mode: doc.dummy_mode,
        razorpay_enabled: await isRazorpayConfigured(),
        product_gst_rates: productGstRates(doc),
      };
    },
    paymentReleaseRequests: async (_p: unknown, args: { filter?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return paymentReleaseService.list(args.filter);
    },
    paymentReleaseRequestsTable: async (_p: unknown, args: { query?: any }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return paymentReleaseService.table(args.query);
    },
    commissionGstTerms: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireAuth(ctx);
      return commissionGstTermsOf(await getFinanceSettings());
    },
    commissionInvoiceFile: async (_p: unknown, args: { release_doc_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return commissionInvoiceFile(args.release_doc_id, { id: user.id, isFinance: hasRole(user, FINANCE_READ) });
    },
    podPaymentReleasesTable: async (
      _p: unknown,
      args: { query?: TableQueryInput | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, FINANCE_READ);
      return paymentReleaseGroupService.table(args.query);
    },
    podPaymentRelease: async (_p: unknown, args: { id: string }, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return paymentReleaseGroupService.detail(args.id);
    },
    podSettlementPreview: async (
      _p: unknown,
      args: {
        pod_id: string;
        venue_bill_amount: number;
        host_user_id?: string | null;
        include_slot_price?: boolean | null;
        venue_pax?: number | null;
        overtime_hours?: number | null;
        venue_extra_amount?: number | null;
      },
      ctx: GraphQLContext
    ) => {
      await assertPodActor(ctx, args.pod_id);
      return computePodSettlement(
        args.pod_id,
        args.venue_bill_amount,
        args.host_user_id ?? null,
        args.include_slot_price,
        venueUsageOf(args)
      );
    },
    myHostPayouts: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return paymentReleaseService.listMine(user.id);
    },
    myVenuePayouts: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return paymentReleaseService.listMineVenue(user.id);
    },
    podFinanceBreakdown: async (_p: unknown, args: { pod_id: string }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      const isAdmin = (user.roles ?? []).some((r) => POD_BREAKDOWN_READ.has(r));
      if (!isAdmin && !(await breakdownService.canViewPodBreakdown(args.pod_id, user.id))) {
        throw new GraphQLError('Only this pod’s host, venue owner, or an admin can view its breakdown', {
          extensions: { code: 'FORBIDDEN' },
        });
      }
      return breakdownService.podFinanceBreakdown(args.pod_id);
    },
    potentialPodEarnings: async (
      _p: unknown,
      args: {
        pod_amount: number;
        no_of_spots: number;
        venue_id?: string | null;
        venue_amount?: number | null;
        pod_type?: string | null;
        venue_commission_on_top?: number | null;
        min_spots?: number | null;
        venue_amount_at_min?: number | null;
        venue_commission_on_top_at_min?: number | null;
        venue_offer_model?: string | null;
        venue_hours?: number | null;
        own_venue?: boolean | null;
      },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      if (args.venue_hours != null && (!Number.isFinite(args.venue_hours) || args.venue_hours < 0 || args.venue_hours > 720)) {
        throw new GraphQLError('venue_hours must be from 0 to 720', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      await assertPreviewVenue(user, args.venue_id);
      return breakdownService.potentialPodEarnings(
        user.id,
        args.pod_amount,
        args.no_of_spots,
        args.venue_id ?? null,
        args.venue_amount ?? null,
        args.pod_type ?? null,
        args.venue_commission_on_top ?? null,
        args.min_spots
          ? {
              spots: args.min_spots,
              venueAmount: args.venue_amount_at_min ?? null,
              commissionOnTop: args.venue_commission_on_top_at_min ?? null,
            }
          : null,
        {
          model: args.venue_offer_model ?? null,
          hours: args.venue_hours ?? null,
          hostCommissionPct: await ownVenuePreviewRate(user.id, args.own_venue, args.venue_id),
        }
      );
    },
    adminPotentialPodEarnings: async (
      _p: unknown,
      args: {
        pod_amount: number;
        no_of_spots: number;
        host_user_id?: string | null;
        venue_id?: string | null;
        venue_slot_id?: string | null;
        pod_type?: string | null;
      },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, ADMIN_POD);
      return breakdownService.adminPotentialPodEarnings({
        hostUserId: args.host_user_id ?? null,
        podAmount: args.pod_amount,
        noOfSpots: args.no_of_spots,
        venueId: args.venue_id ?? null,
        venueSlotId: args.venue_slot_id ?? null,
        podType: args.pod_type ?? null,
      });
    },
    // No requireAuth: this is the marketing site's estimator. It reads the
    // platform's public rates and nothing about anybody.
    publicPodEarningsEstimate: (
      _p: unknown,
      args: { pod_amount: number; no_of_spots: number; venue_amount?: number | null }
    ) =>
      breakdownService.publicPodEarningsEstimate(
        args.pod_amount,
        args.no_of_spots,
        args.venue_amount ?? null
      ),
    suggestedTicketPrices: async (
      _p: unknown,
      args: { no_of_spots: number; venue_id?: string | null; venue_amount?: number | null; own_venue?: boolean | null },
      ctx: GraphQLContext
    ) => {
      const user = requireAuth(ctx);
      await assertPreviewVenue(user, args.venue_id);
      return breakdownService.suggestedTicketPrices(
        user.id,
        args.no_of_spots,
        args.venue_id ?? null,
        args.venue_amount ?? null,
        await ownVenuePreviewRate(user.id, args.own_venue, args.venue_id)
      );
    },
    myHostEarningsSummary: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return breakdownService.hostEarningsSummary(user.id);
    },
    hostInsights: async (_p: unknown, args: { months?: number | null }, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return breakdownService.hostInsights(user.id, args.months ?? 12);
    },
    myVenueEarningsSummary: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      const user = requireAuth(ctx);
      return breakdownService.venueEarningsSummary(user.id);
    },
    financeDashboardStats: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return breakdownService.dashboardStats();
    },
    podCancellations: async (
      _p: unknown,
      args: { kind?: PodCancelKind | null },
      ctx: GraphQLContext
    ) => {
      requireRole(ctx, FINANCE_READ);
      return podCancellationService.list(args.kind);
    },
    podCancellationStats: async (_p: unknown, _a: unknown, ctx: GraphQLContext) => {
      requireRole(ctx, FINANCE_READ);
      return podCancellationService.stats();
    },
  },
  Mutation: {
    updateFinanceSettings: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const actor = requireRole(ctx, ADMIN_RW);
      // Fees, shares and payout rules apply to every city at once.
      assertPlatformFinanceWrite(ctx, ADMIN_RW);
      const input = withoutNulls(args.input);
      // The one field where null means something: it stops offering own-venue pods.
      if (args.input.default_own_venue_commission_pct === null) input.default_own_venue_commission_pct = null;
      validatePctInputs(input);
      validatePayoutInputs(input);
      if (input.invoice_prefix !== undefined) await assertInvoicePrefix(input.invoice_prefix);
      if (input.business_gstin !== undefined) {
        input.business_gstin = assertBusinessGstin(input.business_gstin, await getFinanceSettings());
      }
      // Flatten nested invoice templates to dotted paths — one per FIELD, not
      // per party. Setting a party's whole subdocument REPLACED it, and every
      // field of PartyInvoiceTemplateInput is optional, so saving one field
      // silently wiped the other three; the next read then died on the
      // non-nullable `label` and took the Finance invoice pages with it.
      const set: Record<string, any> = { ...input };
      // The GST rate has one write path, the registration switch: written here it
      // could turn GST on by itself on a document saved before the switch.
      delete set.gst_pct;
      if (input.gst_pct !== undefined) await changeGstPct(input.gst_pct, input.business_gstin, actor.id);
      if (input.invoice_templates) {
        delete set.invoice_templates;
        for (const kind of INVOICE_TEMPLATE_KINDS) {
          const tpl = input.invoice_templates[kind];
          if (!tpl) continue;
          for (const [field, value] of Object.entries(tpl)) {
            if (value !== undefined) set[`invoice_templates.${kind}.${field}`] = value;
          }
        }
      }
      const ratesChanged = HOST_RATE_FIELDS.some((field) => set[field] !== undefined);
      const previous = ratesChanged ? await getFinanceSettings() : null;
      const doc = await FinanceSettingsModel.findOneAndUpdate(
        { singleton_key: 'finance' },
        { $set: set },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
      if (previous) logHostRateChange(actor.id, previous, doc);
      return toPub(doc);
    },
    updateFoodTaxDefaults: async (
      _p: unknown,
      args: { input: { tax_mode: unknown; gst_pct: unknown } },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_RW);
      assertPlatformFinanceWrite(ctx, ADMIN_RW);
      return updateFoodTaxDefaults(args.input, user.id);
    },
    updateGstRegistration: async (
      _p: unknown,
      args: { input: { registered: unknown; gstin?: unknown; gst_pct?: unknown } },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_RW);
      assertPlatformFinanceWrite(ctx, ADMIN_RW);
      return updateGstRegistration(args.input, user.id);
    },
    updateGstSetup: async (_p: unknown, args: { input: GstSetupInput }, ctx: GraphQLContext) => {
      const user = requireRole(ctx, ADMIN_RW);
      assertPlatformFinanceWrite(ctx, ADMIN_RW);
      return updateGstSetup(args.input, user.id);
    },
    createPaymentReleaseRequest: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_POD);
      await assertPodFinanceScope(ctx, ADMIN_POD, () => [args.input?.pod_id]);
      return paymentReleaseService.create(args.input, ctx.user?.id ?? null);
    },
    reviewPaymentReleaseRequest: async (_p: unknown, args: { request_id: string; input: any }, ctx: GraphQLContext) => {
      requireRole(ctx, ADMIN_RW);
      await assertPodFinanceScope(ctx, ADMIN_RW, () => financeTargets.releaseRequest(args.request_id));
      return paymentReleaseService.review(args.request_id, args.input, ctx.user?.id ?? null);
    },
    approvePodPaymentRelease: async (
      _p: unknown,
      args: { id: string; shortfall_funding_note?: string | null },
      ctx: GraphQLContext
    ) => {
      const user = requireRole(ctx, ADMIN_RW);
      // A batch can span pods in several cities — every one must be the admin's.
      await assertPodFinanceScope(ctx, ADMIN_RW, () => financeTargets.releaseGroup(args.id));
      await paymentReleaseService.approveGroup(args.id, user.id, args.shortfall_funding_note);
      return paymentReleaseGroupService.detail(args.id);
    },
    completePodSettlement: async (_p: unknown, args: { input: any }, ctx: GraphQLContext) => {
      const { user, isAdmin, isHost } = await assertPodActor(ctx, args.input.pod_id);
      // The pod's own host settles their pod wherever it is; an admin settling
      // (venue bill, payouts) someone else's pod must administer its city.
      if (!isHost) await assertPodFinanceScope(ctx, ADMIN_POD, () => [args.input.pod_id]);
      return paymentReleaseService.completePod(args.input, { id: user.id, isAdmin });
    },
    setHostDeductions: async (
      _p: unknown,
      args: {
        user_id: string;
        host_commission_pct?: number | null;
        exact?: boolean | null;
        own_venue_commission_pct?: number | null;
      },
      ctx: GraphQLContext
    ) => {
      // Finance + the Onboarding console (Onboarded Hosts) manage host commission.
      const allowed = [...ADMIN_RW, 'ONBOARDING_MANAGER'];
      requireRole(ctx, allowed);
      if (!Types.ObjectId.isValid(args.user_id)) {
        throw new GraphQLError('Invalid user', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      // A city admin sets the commission of their own city's hosts only.
      await assertUserFinanceScope(ctx, allowed, args.user_id);
      const pct = args.host_commission_pct;
      assertHostRate('host_commission_pct', pct);
      const ownPct = args.own_venue_commission_pct;
      assertHostRate('own_venue_commission_pct', ownPct);
      // Without `{ new: true }` this answers with the PRE-update document,
      // which is exactly the before-image the user change log diffs against.
      const before = await UserModel.findByIdAndUpdate(args.user_id, {
        $set: {
          ...commissionSet('finance.host_commission_pct', 'finance.host_commission_zero', commissionWrite(pct, args.exact)),
          ...(ownPct === undefined ? {} : { 'finance.own_venue_commission_pct': ownPct }),
        },
      });
      if (!before) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
      await userAuditService.record({
        userId: args.user_id,
        before,
        after: await UserModel.findById(args.user_id).lean(),
      });
      return true;
    },
    setHostPricingInclusion: async (
      _p: unknown,
      args: { user_id: string; input: Record<string, unknown> },
      ctx: GraphQLContext
    ) => {
      // The same desks that set a host's commission, in their own city.
      requireRole(ctx, HOST_PRICING_STAFF);
      if (!Types.ObjectId.isValid(args.user_id)) {
        throw new GraphQLError('Invalid user', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      await assertUserFinanceScope(ctx, HOST_PRICING_STAFF, args.user_id);
      return writeHostInclusion(args.user_id, args.input);
    },
    // Retired: kept so an installed app's Save is refused with the reason.
    setMyVenuePricingInclusion: (_p: unknown, _args: unknown, ctx: GraphQLContext): never => {
      requireAuth(ctx);
      throw pricingInclusionStaffOnly();
    },
  },
};

/**
 * Writes a host's venue-offer pricing switches (User.finance) and records the
 * change in the user change log, before-image first — as setHostDeductions does.
 */
async function writeHostInclusion(userId: string, input: Record<string, unknown>) {
  const patch = inclusionPatch(input, 'finance.');
  const before = await UserModel.findByIdAndUpdate(userId, { $set: patch });
  if (!before) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
  const after = await UserModel.findById(userId).lean<{ finance?: InclusionOverride | null }>();
  await userAuditService.record({ userId, before, after });
  return inclusionOut(after?.finance);
}
