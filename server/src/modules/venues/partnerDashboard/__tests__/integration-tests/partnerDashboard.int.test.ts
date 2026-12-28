import { Types } from 'mongoose';
import { partnerDashboardService } from '../../partnerDashboard.service';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { BrandPickupLocationModel } from '@modules/venues/brandPickupLocation/brandPickupLocation.model';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { PaymentReleaseModel } from '@modules/finance/finance/paymentRelease.model';

const inDays = (d: number) => new Date(Date.now() + d * 86_400_000);

describe('partnerDashboardService integration', () => {
  it('returns zeroed metrics for a partner with no data', async () => {
    const result = await partnerDashboardService.get(new Types.ObjectId().toString(), {
      from: '2020-01-01',
      to: '2030-01-01',
    });

    expect(result.summary.number_of_pods).toBe(0);
    expect(result.summary.total_earning).toBe(0);
    expect(result.venue.venue_earning).toBe(0);
    expect(result.host.host_earning).toBe(0);
    expect(result.products.product_earning).toBe(0);
    expect(result.venue.added_slots).toBe(0);
    expect(new Date(result.from).getUTCFullYear()).toBe(2020);
  });

  it('counts only upcoming available slots in venue.added_slots', async () => {
    const ownerId = new Types.ObjectId().toString();
    const venue = await VenueModel.create({
      owner_user_id: ownerId,
      status: 'APPROVED',
      is_active: true,
      venue_name: 'Hall',
    });
    await VenueSlotModel.create([
      { venue_id: venue._id, owner_user_id: ownerId, start_at: inDays(2), end_at: inDays(2.1), status: 'AVAILABLE' },
      { venue_id: venue._id, owner_user_id: ownerId, start_at: inDays(3), end_at: inDays(3.1), status: 'AVAILABLE' },
      // Past slot — excluded.
      { venue_id: venue._id, owner_user_id: ownerId, start_at: inDays(-2), end_at: inDays(-1.9), status: 'AVAILABLE' },
      // Booked slot — excluded (no longer an open availability).
      { venue_id: venue._id, owner_user_id: ownerId, start_at: inDays(4), end_at: inDays(4.1), status: 'BOOKED' },
    ]);

    const result = await partnerDashboardService.get(ownerId, { from: '2020-01-01', to: '2030-01-01' });
    expect(result.venue.added_slots).toBe(2);
  });

  it('nets product earning by the Duncit commission (settled basis, not gross)', async () => {
    const ownerId = new Types.ObjectId().toString();
    const productId = new Types.ObjectId();
    await InventoryProductModel.collection.insertOne({
      _id: productId,
      listing_submitted_by_id: ownerId,
      listing_review_status: 'APPROVED',
      commission_pct: 20,
    } as never);
    await PodModel.collection.insertOne({
      _id: new Types.ObjectId(),
      pod_title: 'Jam',
      pod_date_time: new Date('2025-06-01T00:00:00Z'),
      product_requests: [{ product_id: productId, unit_cost: 100, quantity: 2, total_cost: 200 }],
    } as never);

    const result = await partnerDashboardService.get(ownerId, { from: '2020-01-01', to: '2030-01-01' });
    // Gross ₹200 minus the 20% product commission = ₹160 net earning.
    expect(result.products.product_earning).toBe(160);
    expect(result.summary.product_earning).toBe(160);
  });

  it('takes the brand’s own commission first, a filled 0% included', async () => {
    const ownerId = new Types.ObjectId().toString();
    const freeBrand = await EcommBrandModel.create({ owner_user_id: ownerId, brand_name: 'Free', product_commission_zero: true });
    const paidBrand = await EcommBrandModel.create({ owner_user_id: ownerId, brand_name: 'Paid', product_commission_pct: 10 });
    const items = [freeBrand, paidBrand].map((brand) => ({ brand, productId: new Types.ObjectId() }));
    await InventoryProductModel.collection.insertMany(
      items.map(({ brand, productId }) => ({
        _id: productId,
        sku: `ZERO-${brand.brand_name}`,
        brand_id: brand._id,
        listing_submitted_by_id: ownerId,
        listing_review_status: 'APPROVED',
        commission_pct: 20,
      })) as never,
    );
    await PodModel.collection.insertOne({
      _id: new Types.ObjectId(),
      pod_title: 'Fair',
      pod_date_time: new Date('2025-06-01T00:00:00Z'),
      product_requests: items.map(({ productId }) => ({ product_id: productId, unit_cost: 100, quantity: 2, total_cost: 200 })),
    } as never);

    const result = await partnerDashboardService.get(ownerId, { from: '2020-01-01', to: '2030-01-01' });
    // ₹200 at the brand's 0% plus ₹200 less its 10%; the products' 20% applies to neither.
    expect(result.products.product_earning).toBe(380);
  });

  it('charges Finance’s default on a product with neither a brand nor a percentage of its own', async () => {
    const ownerId = new Types.ObjectId().toString();
    const productId = new Types.ObjectId();
    await InventoryProductModel.collection.insertOne({
      _id: productId,
      sku: 'PLAIN-1',
      listing_submitted_by_id: ownerId,
      listing_review_status: 'APPROVED',
    } as never);
    await PodModel.collection.insertOne({
      _id: new Types.ObjectId(),
      pod_title: 'Plain',
      pod_date_time: new Date('2025-06-01T00:00:00Z'),
      product_requests: [{ product_id: productId, unit_cost: 100, quantity: 2, total_cost: 200 }],
    } as never);
    const { default_product_commission_pct: standard } = await getFinanceSettings();

    const result = await partnerDashboardService.get(ownerId, { from: '2020-01-01', to: '2030-01-01' });
    expect(result.products.product_earning).toBe(200 - 2 * standard);
  });

  it('bases venue earning on the pod date, not the release review date', async () => {
    const ownerId = new Types.ObjectId().toString();
    const venue = await VenueModel.create({
      owner_user_id: ownerId,
      status: 'APPROVED',
      is_active: true,
      venue_name: 'Hall',
    });
    const inRangePod = new Types.ObjectId();
    const outOfRangePod = new Types.ObjectId();
    await PodModel.collection.insertMany([
      { _id: inRangePod, club_id: new Types.ObjectId(), pod_title: 'June pod', pod_date_time: new Date('2025-06-15T00:00:00Z'), venue_id: venue._id },
      { _id: outOfRangePod, club_id: new Types.ObjectId(), pod_title: 'Aug pod', pod_date_time: new Date('2025-08-15T00:00:00Z'), venue_id: venue._id },
    ] as never);
    await PaymentReleaseModel.create([
      // Pod is in range → counted.
      {
        release_id: 'REL-IN', kind: 'VENUE_BILLING', status: 'APPROVED', pod_id: inRangePod, pod_title: 'June pod',
        venue_id: venue._id, beneficiary_name: 'V', beneficiary_email: 'v@x.io', amount_requested: 500, approved_amount: 500,
        reviewed_at: new Date('2025-06-20T00:00:00Z'),
      },
      // Pod is OUT of range but the release was reviewed inside the window — must
      // NOT be counted under the pod-date basis (the bug being fixed).
      {
        release_id: 'REL-OUT', kind: 'VENUE_BILLING', status: 'APPROVED', pod_id: outOfRangePod, pod_title: 'Aug pod',
        venue_id: venue._id, beneficiary_name: 'V', beneficiary_email: 'v@x.io', amount_requested: 999, approved_amount: 999,
        reviewed_at: new Date('2025-06-20T00:00:00Z'),
      },
    ]);

    const result = await partnerDashboardService.get(ownerId, { from: '2025-06-01', to: '2025-06-30' });
    expect(result.summary.venue_earning).toBe(500);
    expect(result.venue.venue_earning).toBe(500);
    expect(result.summary.total_earning).toBe(500);
  });

  it('counts a settled release even after its pod is reassigned to another venue', async () => {
    const ownerId = new Types.ObjectId().toString();
    const myVenue = await VenueModel.create({
      owner_user_id: ownerId,
      status: 'APPROVED',
      is_active: true,
      venue_name: 'Mine',
    });
    const reassignedPod = new Types.ObjectId();
    // The pod now points at a DIFFERENT (not-owned) venue, but the release was
    // stamped with myVenue as the beneficiary — the earning must still count.
    await PodModel.collection.insertOne({
      _id: reassignedPod, club_id: new Types.ObjectId(), pod_title: 'Reassigned',
      pod_date_time: new Date('2025-06-15T00:00:00Z'), venue_id: new Types.ObjectId(),
    } as never);
    await PaymentReleaseModel.create({
      release_id: 'REL-REASSIGN', kind: 'VENUE_BILLING', status: 'APPROVED', pod_id: reassignedPod,
      pod_title: 'Reassigned', venue_id: myVenue._id, beneficiary_name: 'V', beneficiary_email: 'v@x.io',
      amount_requested: 300, approved_amount: 300,
    });

    const result = await partnerDashboardService.get(ownerId, { from: '2025-06-01', to: '2025-06-30' });
    expect(result.summary.venue_earning).toBe(300);
  });
});

describe('partnerDashboardService.ecommStats', () => {
  const seedOrder = (over: Record<string, unknown>) =>
    ProductOrderModel.create({
      order_no: `eco-${Math.random().toString(36).slice(2)}`,
      buyer_id: new Types.ObjectId(),
      payment_id: new Types.ObjectId(),
      items_total: 0,
      total: 0,
      fulfilment_method: 'SHIP',
      ...over,
    });

  it('rejects an invalid caller and a foreign/invalid brand narrow', async () => {
    await expect(partnerDashboardService.ecommStats('not-an-id')).rejects.toThrow(/authentication/i);
    const ownerId = new Types.ObjectId().toString();
    await expect(partnerDashboardService.ecommStats(ownerId, 'nope')).rejects.toThrow(/invalid brand/i);
    const foreign = await EcommBrandModel.create({ owner_user_id: new Types.ObjectId(), brand_name: 'Foreign' });
    await expect(partnerDashboardService.ecommStats(ownerId, String(foreign._id))).rejects.toThrow(/not yours/i);
  });

  it('returns zeros for a partner with no brands', async () => {
    const stats = await partnerDashboardService.ecommStats(new Types.ObjectId().toString());
    expect(stats).toEqual({
      total_brands: 0,
      approved_brands: 0,
      total_products: 0,
      approved_products: 0,
      total_warehouses: 0,
      total_orders: 0,
      total_items_sold: 0,
      gross_revenue: 0,
      // What the partner actually keeps, and the per-product table beneath it.
      // Asserted whole on purpose: a tile that quietly stops being returned is
      // a tile that quietly stops rendering.
      net_earnings: 0,
      product_performance: [],
      // No range asked, so no chart.
      trend: [],
    });
  });

  it('aggregates brands, products, warehouses and only the partner\'s countable order lines', async () => {
    const ownerId = new Types.ObjectId().toString();
    const owner = new Types.ObjectId(ownerId);
    const approved = await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'Approved Co', status: 'APPROVED' });
    await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'Draft Co', status: 'DRAFT' });
    const foreignBrand = await EcommBrandModel.create({ owner_user_id: new Types.ObjectId(), brand_name: 'Foreign Co' });

    await InventoryProductModel.create({ product_name: 'Mine A', sku: 'ECO-A', unit_cost: 5, brand_id: approved._id, ownership: 'BRAND', listing_review_status: 'APPROVED' });
    await InventoryProductModel.create({ product_name: 'Mine P', sku: 'ECO-P', unit_cost: 5, brand_id: approved._id, ownership: 'BRAND', listing_review_status: 'PENDING' });
    await InventoryProductModel.create({ product_name: 'Foreign', sku: 'ECO-F', unit_cost: 5, brand_id: foreignBrand._id, ownership: 'BRAND', listing_review_status: 'APPROVED' });

    await BrandPickupLocationModel.create({ owner_kind: 'BRAND', brand_id: approved._id, nickname: 'ECO-WH-1' });
    await BrandPickupLocationModel.create({ owner_kind: 'BRAND', brand_id: foreignBrand._id, nickname: 'ECO-WH-2' });

    const productId = new Types.ObjectId();
    // Countable order: one owned line + one foreign line (only the owned line sums).
    await seedOrder({
      line_items: [
        { product_id: productId, name: 'Mine A', qty: 2, unit_cost: 100.25, gross: 200.505, ownership: 'BRAND', brand_id: approved._id },
        { product_id: productId, name: 'Foreign', qty: 5, unit_cost: 10, gross: 50, ownership: 'BRAND', brand_id: foreignBrand._id },
      ],
    });
    // Second countable order for the same brand.
    await seedOrder({
      line_items: [{ product_id: productId, name: 'Mine A', qty: 1, unit_cost: 100, gross: 100, ownership: 'BRAND', brand_id: approved._id }],
    });
    // Cancelled order — never counted.
    await seedOrder({
      fulfilment_status: 'CANCELLED',
      line_items: [{ product_id: productId, name: 'Mine A', qty: 9, unit_cost: 100, gross: 900, ownership: 'BRAND', brand_id: approved._id }],
    });
    // Foreign-only order — not the partner's sale at all.
    await seedOrder({
      line_items: [{ product_id: productId, name: 'Foreign', qty: 3, unit_cost: 10, gross: 30, ownership: 'BRAND', brand_id: foreignBrand._id }],
    });

    const stats = await partnerDashboardService.ecommStats(ownerId);
    expect(stats.total_brands).toBe(2);
    expect(stats.approved_brands).toBe(1);
    expect(stats.total_products).toBe(2);
    expect(stats.approved_products).toBe(1);
    expect(stats.total_warehouses).toBe(1);
    expect(stats.total_orders).toBe(2);
    expect(stats.total_items_sold).toBe(3);
    // 200.505 + 100 → rounded to 2dp.
    expect(stats.gross_revenue).toBe(300.51);

    // Narrowing to one owned brand keeps the same scope here (single selling brand).
    const narrowed = await partnerDashboardService.ecommStats(ownerId, String(approved._id));
    expect(narrowed.total_brands).toBe(1);
    expect(narrowed.total_orders).toBe(2);
  });
});

describe('partnerDashboardService trend, venue scope and club section', () => {
  const release = (over: Record<string, unknown>) => ({
    release_id: `REL-${Math.random().toString(36).slice(2)}`,
    status: 'APPROVED',
    pod_title: 'Pod',
    beneficiary_name: 'B',
    beneficiary_email: 'b@x.io',
    ...over,
  });
  const pod = (date: string, over: Record<string, unknown> = {}) => ({
    _id: new Types.ObjectId(),
    club_id: new Types.ObjectId(),
    pod_title: 'Pod',
    pod_date_time: new Date(date),
    ...over,
  });
  const NOV = { from: '2026-10-31T18:30:00.000Z', to: '2026-11-30T18:29:59.999Z' };

  it('draws each section week by week over a month and the bars add up to its total', async () => {
    const ownerId = new Types.ObjectId().toString();
    const owner = new Types.ObjectId(ownerId);
    const early = pod('2026-11-02T10:00:00Z', { pod_hosts_id: [owner] });
    const late = pod('2026-11-20T10:00:00Z', { pod_hosts_id: [owner] });
    const waiting = pod('2026-11-21T10:00:00Z', { pod_hosts_id: [owner] });
    const outside = pod('2026-12-05T10:00:00Z', { pod_hosts_id: [owner] });
    await PodModel.collection.insertMany([early, late, waiting, outside] as never);
    await PaymentReleaseModel.create([
      release({ kind: 'HOST_PAYMENT', host_user_id: owner, pod_id: early._id, amount_requested: 400, approved_amount: 400 }),
      release({ kind: 'HOST_PAYMENT', host_user_id: owner, pod_id: late._id, amount_requested: 250, approved_amount: 250 }),
      release({ kind: 'HOST_PAYMENT', host_user_id: owner, pod_id: outside._id, amount_requested: 999, approved_amount: 999 }),
      // Not approved yet: never an earning.
      release({ kind: 'HOST_PAYMENT', status: 'PENDING', host_user_id: owner, pod_id: waiting._id, amount_requested: 77 }),
    ]);

    const result = await partnerDashboardService.get(ownerId, NOV);
    expect(result.host.host_earning).toBe(650);
    expect(result.host.number_of_pods).toBe(3);
    const { trend } = result.host;
    expect(trend.map((point) => point.unit)).toEqual(['WEEK', 'WEEK', 'WEEK', 'WEEK', 'WEEK']);
    expect(trend.map((point) => point.earning)).toEqual([400, 0, 250, 0, 0]);
    expect(trend.map((point) => point.pods)).toEqual([1, 0, 2, 0, 0]);
    expect(trend.every((point) => point.orders === 0)).toBe(true);
    expect(trend.reduce((sum, point) => sum + point.earning, 0)).toBe(result.host.total_earning);
    expect(result.summary.trend.map((point) => point.earning)).toEqual([400, 0, 250, 0, 0]);
    // No venue, product or club money: their bars are all zero.
    expect(result.venue.trend.every((point) => point.earning === 0)).toBe(true);
    expect(result.club.trend.every((point) => point.earning === 0)).toBe(true);
  });

  it('reads a release without an approved amount at its requested amount, and one with neither as nothing', async () => {
    const ownerId = new Types.ObjectId().toString();
    const owner = new Types.ObjectId(ownerId);
    const requested = pod('2026-11-03T10:00:00Z', { pod_hosts_id: [owner] });
    const blank = pod('2026-11-04T10:00:00Z', { pod_hosts_id: [owner] });
    await PodModel.collection.insertMany([requested, blank] as never);
    // Older rows, written before the amounts were required.
    await PaymentReleaseModel.collection.insertMany([
      release({ kind: 'HOST_PAYMENT', host_user_id: owner, pod_id: requested._id, amount_requested: 310 }),
      release({ kind: 'HOST_PAYMENT', host_user_id: owner, pod_id: blank._id }),
    ] as never);

    const result = await partnerDashboardService.get(ownerId, NOV);
    expect(result.host.host_earning).toBe(310);
    expect(result.host.trend.reduce((sum, point) => sum + point.earning, 0)).toBe(310);
  });

  it('counts only events really conducted in the venue section, while its money still reads every pod', async () => {
    const ownerId = new Types.ObjectId().toString();
    const venue = await VenueModel.create({ owner_user_id: ownerId, status: 'APPROVED', is_active: true, venue_name: 'Counted' });
    const at = (day: string, over: Record<string, unknown>) =>
      pod(`2026-11-${day}T10:00:00Z`, { venue_id: venue._id, venue_approval_status: 'APPROVED', ...over });
    const done = { completed_at: new Date('2026-11-29T00:00:00Z') };
    const conducted = at('03', done);
    const endedOnly = at('03', {}); // past its time, never completed
    const testEvent = at('04', { ...done, is_test: true });
    const declined = at('05', { ...done, venue_approval_status: 'DECLINED' });
    await PodModel.collection.insertMany([conducted, endedOnly, testEvent, declined] as never);
    await PaymentReleaseModel.create([
      release({ kind: 'VENUE_BILLING', venue_id: venue._id, pod_id: conducted._id, amount_requested: 300, approved_amount: 300 }),
      release({ kind: 'VENUE_RENTAL', venue_id: venue._id, pod_id: endedOnly._id, amount_requested: 50, approved_amount: 50 }),
    ]);

    const { venue: section, summary } = await partnerDashboardService.get(ownerId, NOV);
    expect(section.number_of_pods).toBe(1);
    expect(section.trend.reduce((sum, point) => sum + point.pods, 0)).toBe(1);
    expect(section.venue_earning).toBe(350);
    expect(section.trend.reduce((sum, point) => sum + point.earning, 0)).toBe(350);
    // The summary is the partner's whole activity, as before.
    expect(summary.number_of_pods).toBe(4);
  });

  it('leaves the slot a test event holds out of every venue slot figure', async () => {
    const ownerId = new Types.ObjectId().toString();
    const venue = await VenueModel.create({ owner_user_id: ownerId, status: 'APPROVED', is_active: true, venue_name: 'Slots' });
    const real = pod('2027-11-10T10:00:00Z', { venue_id: venue._id });
    const testEvent = pod('2027-11-11T10:00:00Z', { venue_id: venue._id, is_test: true });
    await PodModel.collection.insertMany([real, testEvent] as never);
    const slot = (day: number, over: Record<string, unknown>) => ({
      venue_id: venue._id, owner_user_id: ownerId, start_at: inDays(day), end_at: inDays(day + 0.1), price: 100, ...over,
    });
    await VenueSlotModel.create([
      slot(2, { status: 'BOOKED', booked_by_pod_id: real._id }),
      slot(3, { status: 'BOOKED', booked_by_pod_id: testEvent._id }),
      slot(4, { status: 'AVAILABLE' }),
    ]);
    expect(await partnerDashboardService.venueStats(ownerId, String(venue._id))).toMatchObject({
      booked_slots: 1, booked_earning: 100, upcoming_slots: 2, potential_earning: 200,
    });
  });

  it('answers zero slot figures for an owner who has no venue yet', async () => {
    expect(await partnerDashboardService.venueStats(new Types.ObjectId().toString())).toMatchObject({
      booked_slots: 0, booked_earning: 0, upcoming_slots: 0, potential_earning: 0,
    });
  });

  it('narrows only the venue section to the picked venue and refuses one that is not the caller\'s', async () => {
    const ownerId = new Types.ObjectId().toString();
    const [first, second] = await VenueModel.create([
      { owner_user_id: ownerId, status: 'APPROVED', is_active: true, venue_name: 'First' },
      { owner_user_id: ownerId, status: 'APPROVED', is_active: true, venue_name: 'Second' },
    ]);
    const held = { venue_approval_status: 'APPROVED', completed_at: new Date('2026-11-13T00:00:00Z') };
    const atFirst = pod('2026-11-10T10:00:00Z', { venue_id: first._id, ...held });
    const atSecond = pod('2026-11-12T10:00:00Z', { venue_id: second._id, ...held });
    await PodModel.collection.insertMany([atFirst, atSecond] as never);
    await PaymentReleaseModel.create([
      release({ kind: 'VENUE_BILLING', venue_id: first._id, pod_id: atFirst._id, amount_requested: 300, approved_amount: 300 }),
      release({ kind: 'VENUE_RENTAL', venue_id: second._id, pod_id: atSecond._id, amount_requested: 120, approved_amount: 120 }),
    ]);
    await VenueSlotModel.create([
      { venue_id: first._id, owner_user_id: ownerId, start_at: inDays(2), end_at: inDays(2.1), status: 'AVAILABLE' },
      { venue_id: second._id, owner_user_id: ownerId, start_at: inDays(3), end_at: inDays(3.1), status: 'AVAILABLE' },
    ]);

    const all = await partnerDashboardService.get(ownerId, NOV);
    expect(all.venue.venue_earning).toBe(420);
    expect(all.venue.number_of_pods).toBe(2);
    expect(all.venue.added_slots).toBe(2);

    const one = await partnerDashboardService.get(ownerId, { ...NOV, venue_id: String(second._id) });
    expect(one.venue.venue_earning).toBe(120);
    expect(one.venue.number_of_pods).toBe(1);
    expect(one.venue.added_slots).toBe(1);
    expect(one.venue.trend.reduce((sum, point) => sum + point.earning, 0)).toBe(120);
    // The summary still covers every venue, slots included.
    expect(one.summary.venue_earning).toBe(420);
    expect(one.summary.added_slots).toBe(2);

    await expect(partnerDashboardService.get(ownerId, { ...NOV, venue_id: 'nope' })).rejects.toThrow(/invalid venue/i);
    const foreign = await VenueModel.create({ owner_user_id: new Types.ObjectId(), status: 'APPROVED', venue_name: 'Theirs' });
    await expect(
      partnerDashboardService.get(ownerId, { ...NOV, venue_id: String(foreign._id) }),
    ).rejects.toThrow(/not yours/i);
  });

  it('counts the caller\'s own approved club-admin payouts on pods in the range, outside the summary', async () => {
    const adminId = new Types.ObjectId().toString();
    const admin = new Types.ObjectId(adminId);
    const paid = pod('2026-11-15T10:00:00Z', { pod_amount: 200, pod_attendees: [] });
    const later = pod('2027-01-15T10:00:00Z');
    const someoneElses = pod('2026-11-16T10:00:00Z');
    await PodModel.collection.insertMany([paid, later, someoneElses] as never);
    await PaymentReleaseModel.create([
      release({ kind: 'CLUB_ADMIN', host_user_id: admin, pod_id: paid._id, amount_requested: 90, approved_amount: 80 }),
      release({ kind: 'CLUB_ADMIN', host_user_id: admin, pod_id: later._id, amount_requested: 60, approved_amount: 60 }),
      release({ kind: 'CLUB_ADMIN', host_user_id: new Types.ObjectId(), pod_id: someoneElses._id, amount_requested: 70, approved_amount: 70 }),
    ]);

    const result = await partnerDashboardService.get(adminId, NOV);
    expect(result.club.total_earning).toBe(80);
    expect(result.club.number_of_pods).toBe(1);
    expect(result.club.trend.map((point) => point.earning)).toEqual([0, 0, 80, 0, 0]);
    expect(result.club.trend.map((point) => point.pods)).toEqual([0, 0, 1, 0, 0]);
    expect(result.summary.total_earning).toBe(0);
  });
});

describe('partnerDashboardService.ecommStats over a range', () => {
  it('narrows sales to orders placed in the range and draws them net', async () => {
    const ownerId = new Types.ObjectId().toString();
    const brand = await EcommBrandModel.create({ owner_user_id: new Types.ObjectId(ownerId), brand_name: 'Ranged Co', status: 'APPROVED' });
    const productId = new Types.ObjectId();
    await InventoryProductModel.collection.insertOne({ _id: productId, brand_id: brand._id, ownership: 'BRAND', commission_pct: 10 } as never);
    await ProductOrderModel.create({
      order_no: `eco-${Math.random().toString(36).slice(2)}`,
      buyer_id: new Types.ObjectId(),
      payment_id: new Types.ObjectId(),
      items_total: 0,
      total: 0,
      fulfilment_method: 'SHIP',
      line_items: [{ product_id: productId, name: 'Mug', qty: 2, unit_cost: 100, gross: 200, ownership: 'BRAND', brand_id: brand._id }],
    });

    const thisWeek = await partnerDashboardService.ecommStats(ownerId, null, {
      from: inDays(-3).toISOString(),
      to: inDays(1).toISOString(),
    });
    expect(thisWeek.total_orders).toBe(1);
    expect(thisWeek.net_earnings).toBe(180);
    expect(thisWeek.trend.map((point) => point.unit)).toEqual(['WEEK']);
    expect(thisWeek.trend.reduce((sum, point) => sum + point.earning, 0)).toBe(180);

    const longAgo = await partnerDashboardService.ecommStats(ownerId, null, { from: '2020-01-01', to: '2020-12-31' });
    expect(longAgo.total_orders).toBe(0);
    expect(longAgo.net_earnings).toBe(0);
    expect(longAgo.trend.every((point) => point.earning === 0)).toBe(true);

    // No range: everything, and no chart.
    const allTime = await partnerDashboardService.ecommStats(ownerId);
    expect(allTime.total_orders).toBe(1);
    expect(allTime.trend).toEqual([]);

    // One end alone is not a range.
    await expect(partnerDashboardService.ecommStats(ownerId, null, { from: '2026-01-01' })).rejects.toThrow(/valid dashboard date range/i);
    await expect(partnerDashboardService.ecommStats(ownerId, null, { to: '2026-01-01' })).rejects.toThrow(/valid dashboard date range/i);
  });
});

describe('partnerDashboardService.ecommStats with odd sales rows', () => {
  it('draws a line of a product since deleted at its full price, and a line with no amount as nothing', async () => {
    const ownerId = new Types.ObjectId().toString();
    const brand = await EcommBrandModel.create({ owner_user_id: new Types.ObjectId(ownerId), brand_name: 'Odd Co', status: 'APPROVED' });
    const gone = new Types.ObjectId();
    await ProductOrderModel.collection.insertOne({
      order_no: `eco-${Math.random().toString(36).slice(2)}`,
      buyer_id: new Types.ObjectId(),
      fulfilment_status: 'PLACED',
      created_at: new Date(),
      line_items: [
        { product_id: gone, name: 'Gone', qty: 1, gross: 150, brand_id: brand._id },
        { product_id: gone, name: 'Free', qty: 1, brand_id: brand._id },
      ],
    } as never);

    const stats = await partnerDashboardService.ecommStats(ownerId, null, {
      from: inDays(-3).toISOString(),
      to: inDays(1).toISOString(),
    });
    expect(stats.trend.reduce((sum, point) => sum + point.earning, 0)).toBe(150);
    // Two lines of one order: one order on the chart.
    expect(stats.trend.reduce((sum, point) => sum + point.orders, 0)).toBe(1);
  });

  it('reads an empty answer from the sales query as no sales', async () => {
    const ownerId = new Types.ObjectId().toString();
    await EcommBrandModel.create({ owner_user_id: new Types.ObjectId(ownerId), brand_name: 'Quiet Co', status: 'APPROVED' });
    const aggregate = jest.spyOn(ProductOrderModel, 'aggregate').mockResolvedValueOnce([] as never);
    const stats = await partnerDashboardService.ecommStats(ownerId, null, { from: '2026-11-01T00:00:00Z', to: '2026-11-30T00:00:00Z' });
    expect(stats.total_orders).toBe(0);
    expect(stats.product_performance).toEqual([]);
    expect(stats.trend.every((point) => point.earning === 0)).toBe(true);
    aggregate.mockRestore();
  });
});
