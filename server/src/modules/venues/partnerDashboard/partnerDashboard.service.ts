import { commissionOverride } from '@modules/finance/finance/commissionOverride';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { BrandPickupLocationModel } from '@modules/venues/brandPickupLocation/brandPickupLocation.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { isConductedVenueEvent, type VenueEventFields } from '@modules/pods/pod/pod.events';
import { payingSeats } from '@modules/finance/finance/breakdown.math';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { earningBuckets, earningTrend, type EarningBucket } from './partnerDashboard.trend';

/** Order states that never count toward a partner's e-commerce sales. */
export const EXCLUDED_ORDER_STATUSES = ['CANCELLED', 'FAILED', 'RTO'];

/** How many products the E-Commerce Brand Dashboard's performance chart plots.
 * Earnings are summed over EVERY sold product — only the chart is topped. */
const PERFORMANCE_ROWS = 12;

interface DashboardRange {
  from: string;
  to: string;
  /** Narrows the venue section to one of the caller's venues. */
  venue_id?: string | null;
}

interface EarningsParts {
  venue?: number;
  host?: number;
  product?: number;
}

function parseRange(range: DashboardRange) {
  const from = new Date(range.from);
  const to = new Date(range.to);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new GraphQLError('Select a valid dashboard date range', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  if (from.getTime() > to.getTime()) {
    throw new GraphQLError('From date must be before to date', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return { from, to };
}

/** A payout release, as the dashboard reads it. */
interface ReleaseRow {
  pod_id?: unknown;
  venue_id?: unknown;
  approved_amount?: number | null;
  amount_requested?: number | null;
}

/** A pod, as the earnings chart reads it. */
interface PodRow extends VenueEventFields {
  _id: unknown;
  pod_date_time?: Date | null;
}

/** One sold order line, for the brand's earnings chart. */
interface SaleLine {
  at: Date;
  order_id: unknown;
  product_id: unknown;
  gross: number;
}

const money = (value: number) => Math.round((Number(value) || 0) * 100) / 100;

function podGross(pods: any[]) {
  // Per SEAT, not per person — a local copy of the head count lived here and
  // counted buyers, so a pod that sold 29 seats to 10 people reported ten
  // tickets of partner revenue. One definition now, in the finance engine.
  return money(
    pods.reduce(
      (sum, pod) =>
        sum +
        Number(pod.pod_amount || 0) *
          payingSeats(pod.pod_attendees, pod.pod_hosts_id, pod.extra_seats),
      0
    )
  );
}

const releaseAmount = (doc: ReleaseRow) => Number(doc.approved_amount ?? doc.amount_requested ?? 0);

function releaseTotal(docs: any[]) {
  return money(docs.reduce((sum, doc) => sum + releaseAmount(doc), 0));
}

const clampPct = (n: number) => Math.min(100, Math.max(0, Number(n) || 0));

/**
 * A partner's product earning is the NET of the Duncit commission (gross −
 * commission), mirroring the product invoice/payout (productInvoice.service).
 * Netting keeps product on the same "actual earning" footing as the venue/host
 * payout releases, so Summary Total reflects real earning rather than gross retail.
 */
function productTotal(pods: any[], productIds: Set<string>, commissionByProduct: Map<string, number>) {
  return money(pods.reduce((sum, pod) => {
    const items = pod.product_requests ?? [];
    return sum + items.reduce((itemSum: number, item: any) => {
      const pid = String(item.product_id);
      if (!productIds.has(pid)) return itemSum;
      const gross = Number(item.total_cost ?? Number(item.unit_cost || 0) * Number(item.quantity || 0));
      const pct = commissionByProduct.get(pid) ?? 0;
      return itemSum + gross * (1 - pct / 100);
    }, 0);
  }, 0));
}

/**
 * Duncit's cut of one product, as a percentage: the brand's override first, then
 * the product's own, then the finance default. Same precedence — and therefore
 * the same number — as the product invoice a seller is actually paid on.
 */
function commissionPctFor(product: any, brandPctById: Map<string, number | null>, defaultPct: number) {
  const brandPct = product.brand_id ? brandPctById.get(String(product.brand_id)) : null;
  return clampPct(brandPct ?? (product.commission_pct || defaultPct));
}

/**
 * One pass over the partner's sold line items: the headline totals AND the same
 * money split per product, so the KPI cards and the performance chart can never
 * disagree about what sold.
 */
async function ecommSales(brandIds: any[], window?: { from: Date; to: Date } | null) {
  const empty = { items: 0, revenue: 0, orders: [] as any[], byProduct: [] as any[], byDate: [] as SaleLine[] };
  if (brandIds.length === 0) return empty;
  const mine = { 'line_items.brand_id': { $in: brandIds } };
  const rows = await ProductOrderModel.aggregate([
    {
      $match: {
        ...mine,
        fulfilment_status: { $nin: EXCLUDED_ORDER_STATUSES },
        // An order belongs to the range of the day it was placed.
        ...(window ? { created_at: { $gte: window.from, $lte: window.to } } : {}),
      },
    },
    { $unwind: '$line_items' },
    { $match: mine },
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              items: { $sum: '$line_items.qty' },
              revenue: { $sum: '$line_items.gross' },
              orders: { $addToSet: '$_id' },
            },
          },
        ],
        byProduct: [
          {
            $group: {
              _id: '$line_items.product_id',
              name: { $first: '$line_items.name' },
              units: { $sum: '$line_items.qty' },
              gross: { $sum: '$line_items.gross' },
            },
          },
          { $sort: { gross: -1 } },
        ],
        // Per order line, for the chart: when it sold and which product it was.
        ...(window
          ? { byDate: [{ $project: { _id: 0, at: '$created_at', order_id: '$_id', product_id: '$line_items.product_id', gross: '$line_items.gross' } }] }
          : {}),
      },
    },
  ]);
  const facet = rows[0] ?? {};
  const totals = facet.totals?.[0] ?? empty;
  return { ...empty, ...totals, byProduct: facet.byProduct ?? [], byDate: facet.byDate ?? [] };
}

/** Duncit's cut per sold product, keyed by product id. */
export async function soldCommissionPcts(soldProductIds: any[]) {
  const byProduct = new Map<string, number>();
  if (soldProductIds.length === 0) return byProduct;
  const [products, fs] = await Promise.all([
    InventoryProductModel.find({ _id: { $in: soldProductIds } })
      .select('_id commission_pct brand_id')
      .lean(),
    getFinanceSettings(),
  ]);
  const brandIds = [...new Set(products.map((p: any) => String(p.brand_id ?? '')).filter(Boolean))];
  const brands = brandIds.length
    ? await EcommBrandModel.find({ _id: { $in: brandIds } }).select('product_commission_pct product_commission_zero').lean()
    : [];
  const brandPctById = new Map(brands.map((b: any) => [String(b._id), commissionOverride(b.product_commission_pct, b.product_commission_zero)]));
  products.forEach((product: any) => {
    byProduct.set(
      String(product._id),
      commissionPctFor(product, brandPctById, fs.default_product_commission_pct),
    );
  });
  return byProduct;
}

/** Sold products with the Duncit commission taken off, best-selling first. */
export function performanceRows(byProduct: any[], pctById: Map<string, number>) {
  return byProduct.map((row: any) => {
    const gross = money(row.gross);
    const pct = pctById.get(String(row._id)) ?? 0;
    return {
      product_id: String(row._id),
      name: row.name ?? '',
      units_sold: row.units ?? 0,
      gross_revenue: gross,
      net_earnings: money(gross * (1 - pct / 100)),
    };
  });
}

function uniquePods(groups: any[][]) {
  const byId = new Map<string, any>();
  groups.flat().forEach((pod) => byId.set(String(pod._id), pod));
  return Array.from(byId.values());
}

function metrics(pods: any[], earnings: EarningsParts, addedSlots = 0) {
  const venue = money(earnings.venue ?? 0);
  const host = money(earnings.host ?? 0);
  const product = money(earnings.product ?? 0);
  return {
    total_earning: money(venue + host + product),
    number_of_pods: pods.length,
    pods_earning: podGross(pods),
    venue_earning: venue,
    host_earning: host,
    product_earning: product,
    added_slots: addedSlots,
  };
}

/** What one dashboard section is made of, so its chart can be drawn from the same rows as its totals. */
interface SectionRows {
  pods: PodRow[];
  releases: ReleaseRow[];
  /** The section's product earning on one pod (0 when the section has none). */
  productOf: (pod: PodRow) => number;
  /** Which pods the bars count (default: every one). Money is never filtered by it. */
  counts?: (pod: PodRow) => boolean;
}

/**
 * A section's bars: each pod adds itself and its product earning on its date,
 * each payout release adds its amount on its POD's date — the same pod-date
 * basis the totals use, so the bars add up to the section's total earning.
 */
function sectionTrend(buckets: EarningBucket[], rows: SectionRows, podDate: Map<string, Date>) {
  const counts = rows.counts ?? (() => true);
  const items = [
    ...rows.pods.map((pod) => ({ at: pod.pod_date_time, earning: rows.productOf(pod), pods: counts(pod) ? 1 : 0 })),
    ...rows.releases.map((release) => ({
      at: podDate.get(String(release.pod_id)),
      earning: releaseAmount(release),
      pods: 0,
    })),
  ];
  return earningTrend(buckets, items, (item) => item);
}

/** The venues the venue section covers: all the caller's, or the one `venueId` names (refused when it is not theirs). */
function scopeVenues<T extends { _id: unknown }>(venues: T[], venueId?: string | null): T[] {
  if (!venueId) return venues;
  if (!Types.ObjectId.isValid(venueId)) {
    throw new GraphQLError('Invalid venue id', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const scoped = venues.filter((venue) => String(venue._id) === venueId);
  if (scoped.length === 0) {
    throw new GraphQLError('Venue not found or not yours', { extensions: { code: 'NOT_FOUND' } });
  }
  return scoped;
}

export const partnerDashboardService = {
  /** Venue KPI cards for the partner portal's Venue Dashboard. Scope = one of
   * the owner's venues (venue_id) or all of them. Potential earning = the value
   * of the whole upcoming published calendar (every future slot's price). */
  async venueStats(userId: string, venueId?: string | null) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new GraphQLError('Authentication required', { extensions: { code: 'UNAUTHENTICATED' } });
    }
    const owner = new Types.ObjectId(userId);
    const venueFilter: any = { owner_user_id: owner };
    if (venueId) {
      if (!Types.ObjectId.isValid(venueId)) {
        throw new GraphQLError('Invalid venue id', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      venueFilter._id = new Types.ObjectId(venueId);
    }
    const venues = await VenueModel.find(venueFilter).select('_id status capacity').lean();
    if (venueId && venues.length === 0) {
      throw new GraphQLError('Venue not found or not yours', { extensions: { code: 'NOT_FOUND' } });
    }
    const venueIds = venues.map((v) => v._id);

    const byStatus = new Map<string, { count: number; total: number }>();
    if (venueIds.length) {
      // A slot held by a test event is no booking and no earning.
      const testPods = await PodModel.find({ venue_id: { $in: venueIds }, is_test: true }).select('_id').lean();
      // A pending request the venue has already countered waits on the HOST,
      // so it is bucketed apart: "pending requests" are the ones the venue answers.
      const rows = await VenueSlotModel.aggregate([
        {
          $match: {
            venue_id: { $in: venueIds },
            start_at: { $gte: new Date() },
            booked_by_pod_id: { $nin: testPods.map((pod) => pod._id) },
          },
        },
        {
          $group: {
            _id: {
              $cond: [{ $and: [{ $eq: ['$status', 'PENDING'] }, { $eq: ['$offer.status', 'COUNTERED'] }] }, 'COUNTERED', '$status'],
            },
            count: { $sum: 1 },
            total: { $sum: '$price' },
          },
        },
      ]);
      rows.forEach((r: any) => byStatus.set(String(r._id), { count: r.count ?? 0, total: r.total ?? 0 }));
    }
    const stat = (status: string) => byStatus.get(status) ?? { count: 0, total: 0 };
    const upcoming = ['AVAILABLE', 'PENDING', 'COUNTERED', 'BOOKED'].map(stat);

    return {
      total_venues: venues.length,
      approved_venues: venues.filter((v) => v.status === 'APPROVED').length,
      total_capacity: venues.reduce((sum, v) => sum + (v.capacity ?? 0), 0),
      potential_earning: upcoming.reduce((sum, s) => sum + s.total, 0),
      booked_earning: stat('BOOKED').total,
      upcoming_slots: upcoming.reduce((sum, s) => sum + s.count, 0),
      booked_slots: stat('BOOKED').count,
      pending_requests: stat('PENDING').count,
    };
  },

  /** E-commerce KPI cards for the partner portal's E-Commerce Dashboard. Scope =
   * one of the owner's brands (brand_doc_id) or all of them. Sales figures come
   * from ProductOrder line items only (pod product_requests earnings are a
   * separate stream on the main dashboard). */
  async ecommStats(userId: string, brandDocId?: string | null, range?: { from?: string | null; to?: string | null }) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new GraphQLError('Authentication required', { extensions: { code: 'UNAUTHENTICATED' } });
    }
    const brandFilter: any = { owner_user_id: new Types.ObjectId(userId) };
    if (brandDocId) {
      if (!Types.ObjectId.isValid(brandDocId)) {
        throw new GraphQLError('Invalid brand id', { extensions: { code: 'BAD_USER_INPUT' } });
      }
      brandFilter._id = new Types.ObjectId(brandDocId);
    }
    const brands = await EcommBrandModel.find(brandFilter).select('_id status').lean();
    if (brandDocId && brands.length === 0) {
      throw new GraphQLError('Brand not found or not yours', { extensions: { code: 'NOT_FOUND' } });
    }
    const brandIds = brands.map((b) => b._id);

    const productScope = { brand_id: { $in: brandIds }, ownership: 'BRAND' };
    const [totalProducts, approvedProducts, totalWarehouses] = brandIds.length
      ? await Promise.all([
          InventoryProductModel.countDocuments(productScope),
          InventoryProductModel.countDocuments({ ...productScope, listing_review_status: 'APPROVED' }),
          BrandPickupLocationModel.countDocuments({ owner_kind: 'BRAND', brand_id: { $in: brandIds } }),
        ])
      : [0, 0, 0];

    // Both ends or neither: a range narrows the sales to orders placed in it.
    const window = range?.from || range?.to ? parseRange({ from: range.from ?? '', to: range.to ?? '' }) : null;
    const sales = await ecommSales(brandIds, window);
    const pctById = await soldCommissionPcts(sales.byProduct.map((row: any) => row._id));
    const performance = performanceRows(sales.byProduct, pctById);
    // The chart: each sold line, netted like the totals, on the day it sold.
    const trend = window
      ? earningTrend(earningBuckets(window.from, window.to), sales.byDate, (line: SaleLine) => ({
          at: line.at,
          earning: Number(line.gross || 0) * (1 - (pctById.get(String(line.product_id)) ?? 0) / 100),
          pods: 0,
          order: line.order_id,
        }))
      : [];

    return {
      total_brands: brands.length,
      approved_brands: brands.filter((b) => b.status === 'APPROVED').length,
      total_products: totalProducts,
      approved_products: approvedProducts,
      total_warehouses: totalWarehouses,
      total_orders: sales.orders.length,
      total_items_sold: sales.items,
      gross_revenue: money(sales.revenue),
      // Netted, like the venue/host payout releases — what the partner is paid,
      // not what the shopper paid.
      net_earnings: money(performance.reduce((sum, row) => sum + row.net_earnings, 0)),
      product_performance: performance.slice(0, PERFORMANCE_ROWS),
      trend,
    };
  },

  async get(userId: string, range: DashboardRange) {
    if (!Types.ObjectId.isValid(userId)) {
      throw new GraphQLError('Authentication required', { extensions: { code: 'UNAUTHENTICATED' } });
    }
    const userObjectId = new Types.ObjectId(userId);
    const { from, to } = parseRange(range);
    const podDateFilter = { pod_date_time: { $gte: from, $lte: to } };

    const [venues, products] = await Promise.all([
      VenueModel.find({ owner_user_id: userObjectId }).select('_id status').lean(),
      InventoryProductModel.find({ listing_submitted_by_id: userId })
        .select('_id listing_review_status commission_pct brand_id')
        .lean(),
    ]);
    // The venue SECTION can follow one venue (the app's venue picker); the
    // summary always covers every venue, so its figures never depend on it.
    const sectionVenueIds = new Set(scopeVenues(venues, range.venue_id).map((venue) => String(venue._id)));
    const inSection = (venueId: unknown) => sectionVenueIds.has(String(venueId));
    const venueIds = venues.map((venue) => venue._id);
    const productIds = products.map((product) => product._id);
    const productIdSet = new Set(productIds.map(String));

    // Duncit commission per product (brand override → per-product → global
    // default) so product earning is netted like venue/host settled payouts.
    const fs = await getFinanceSettings();
    const brandIds = [...new Set(products.map((p: any) => String(p.brand_id ?? '')).filter(Boolean))];
    const brands = brandIds.length
      ? await EcommBrandModel.find({ _id: { $in: brandIds } }).select('product_commission_pct product_commission_zero').lean()
      : [];
    const brandPctById = new Map(brands.map((b: any) => [String(b._id), commissionOverride(b.product_commission_pct, b.product_commission_zero)]));
    const commissionByProduct = new Map<string, number>(
      products.map((p: any) => [
        String(p._id),
        commissionPctFor(p, brandPctById, fs.default_product_commission_pct),
      ]),
    );
    const productsOf = (pods: PodRow[]) => productTotal(pods, productIdSet, commissionByProduct);

    // Pods drive pod counts + product earning (current membership, in range).
    const [hostPods, venuePods, productPods] = await Promise.all([
      PodModel.find({ pod_hosts_id: userObjectId, ...podDateFilter }).lean(),
      venueIds.length ? PodModel.find({ venue_id: { $in: venueIds }, ...podDateFilter }).lean() : [],
      productIds.length ? PodModel.find({ 'product_requests.product_id': { $in: productIds }, ...podDateFilter }).lean() : [],
    ]);

    // Venue / host / club-admin earning = APPROVED payout releases whose
    // IMMUTABLE beneficiary (venue_id / host_user_id, stamped when the pod
    // settled) is this partner, AND whose pod falls in the selected range.
    // Keying on the release's own beneficiary + pod date — not the pod's
    // CURRENT venue/host membership — puts every stream on the same pod-date
    // basis as the displayed activity WITHOUT dropping a real settled earning
    // when a pod is later reassigned to a different host/venue.
    const releaseFields = 'approved_amount amount_requested pod_id venue_id';
    const [venueReleasesAll, hostReleasesAll, clubReleasesAll] = await Promise.all([
      venueIds.length
        ? PaymentReleaseModel.find({
            // Rented-item payouts are venue earnings too.
            kind: { $in: ['VENUE_BILLING', 'VENUE_RENTAL'] },
            status: 'APPROVED',
            venue_id: { $in: venueIds },
          })
            .select(releaseFields)
            .lean()
        : [],
      PaymentReleaseModel.find({ kind: 'HOST_PAYMENT', status: 'APPROVED', host_user_id: userObjectId })
        .select(releaseFields)
        .lean(),
      // A club admin's cut is released to them as the beneficiary user.
      PaymentReleaseModel.find({ kind: 'CLUB_ADMIN', status: 'APPROVED', host_user_id: userObjectId })
        .select(releaseFields)
        .lean(),
    ]);
    const releasePodIds = [
      ...new Set([...venueReleasesAll, ...hostReleasesAll, ...clubReleasesAll].map((r) => String(r.pod_id))),
    ];
    const inRangeReleasePods = releasePodIds.length
      ? await PodModel.find({ _id: { $in: releasePodIds }, ...podDateFilter })
          .select('_id pod_date_time pod_amount pod_attendees pod_hosts_id extra_seats')
          .lean()
      : [];
    const podDate = new Map<string, Date>(inRangeReleasePods.map((p) => [String(p._id), p.pod_date_time]));
    const inRange = (r: ReleaseRow) => podDate.has(String(r.pod_id));
    const venueReleases = venueReleasesAll.filter(inRange);
    const hostReleases = hostReleasesAll.filter(inRange);
    const clubReleases = clubReleasesAll.filter(inRange);
    const clubPodIds = new Set(clubReleases.map((r) => String(r.pod_id)));
    const clubPods = inRangeReleasePods.filter((p) => clubPodIds.has(String(p._id)));
    const sectionVenuePods = venuePods.filter((pod) => inSection(pod.venue_id));
    const sectionVenueReleases = venueReleases.filter((r) => inSection(r.venue_id));

    const summaryPods = uniquePods([hostPods, venuePods, productPods]);
    const venueEarning = releaseTotal(venueReleases);
    const hostEarning = releaseTotal(hostReleases);
    const summaryProductEarning = productsOf(productPods);

    // Upcoming, still-available slots the owner has published: across every
    // venue for the summary, across the section's venues for the venue section.
    const countSlots = (ids: unknown[]) =>
      ids.length
        ? VenueSlotModel.countDocuments({ venue_id: { $in: ids }, status: 'AVAILABLE', start_at: { $gte: new Date() } })
        : Promise.resolve(0);
    const addedSlots = await countSlots(venueIds);
    const sectionSlots = range.venue_id ? await countSlots(venueIds.filter((id) => inSection(id))) : addedSlots;

    const buckets = earningBuckets(from, to);
    const productOf = (pod: PodRow) => productsOf([pod]);
    const trend = (rows: SectionRows) => sectionTrend(buckets, rows, podDate);

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      summary: {
        ...metrics(summaryPods, { venue: venueEarning, host: hostEarning, product: summaryProductEarning }, addedSlots),
        trend: trend({ pods: summaryPods, releases: [...venueReleases, ...hostReleases], productOf }),
      },
      venue: {
        ...metrics(
          sectionVenuePods,
          { venue: releaseTotal(sectionVenueReleases), product: productsOf(sectionVenuePods) },
          sectionSlots,
        ),
        // Events the venue really hosted; its money still reads every pod above.
        number_of_pods: sectionVenuePods.filter(isConductedVenueEvent).length,
        trend: trend({ pods: sectionVenuePods, releases: sectionVenueReleases, productOf, counts: isConductedVenueEvent }),
      },
      host: {
        ...metrics(hostPods, { host: hostEarning, product: productsOf(hostPods) }),
        trend: trend({ pods: hostPods, releases: hostReleases, productOf }),
      },
      products: {
        ...metrics(productPods, { product: summaryProductEarning }),
        trend: trend({ pods: productPods, releases: [], productOf }),
      },
      // A club admin earns their cut only; the pods are the ones it was paid on.
      club: {
        ...metrics(clubPods, { host: releaseTotal(clubReleases) }),
        trend: trend({ pods: clubPods, releases: clubReleases, productOf: () => 0 }),
      },
    };
  },
};