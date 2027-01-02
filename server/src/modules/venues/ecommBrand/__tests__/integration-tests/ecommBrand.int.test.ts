import bcrypt from 'bcryptjs';
import { Types } from 'mongoose';
import { ecommBrandService } from '../../ecommBrand.service';
import { ecommBrandResolvers } from '../../ecommBrand.resolver';
import { EcommBrandModel } from '../../ecommBrand.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { UserModel } from '@modules/access/user/user.model';
import { makeContext } from '@test/harness';

/**
 * Every required wizard step filled — what `submit` and `approve` refuse
 * without. The two vendor connections are flags the probes write, so a test
 * sets them straight on the document (`connectBoth`) instead of dialling out.
 */
const READY = {
  description: 'Handmade home decor and apparel.',
  registered_business_name: 'Acme Co Pvt Ltd',
  gstin: '29AABCA1234F1ZP',
  address_line1: '12 Market Street, Koregaon Park',
  city: 'Pune',
  state: 'Maharashtra',
  postal_code: '411001',
  product_categories: ['Decor', 'Apparel'],
  logo_url: 'https://ik.imagekit.io/duncit/brands/acme-logo.png',
  documents: [{ type: 'GST certificate', url: 'https://ik.imagekit.io/duncit/brands/acme-gst.pdf' }],
};

const connectBoth = (brandId: unknown) =>
  EcommBrandModel.updateOne(
    { _id: brandId },
    { $set: { 'integrations.shiprocket.connected': true, 'integrations.razorpay.connected': true } }
  );

describe('ecommBrandService integration', () => {
  const newOwner = () => new Types.ObjectId().toString();

  it('saves a draft, then submits it for review', async () => {
    const owner = newOwner();
    const draft = await ecommBrandService.save(owner, null, {
      ...READY,
      brand_name: 'Acme Co',
      contact_email: 'owner@acme.com',
    });
    expect(draft.status).toBe('DRAFT');
    expect(draft.brand_name).toBe('Acme Co');
    expect(draft.integrations.shiprocket.connected).toBe(false);

    // Integration is the wizard's LAST step and does not gate review: a brand
    // with no vendor connected is still submitted — it just is not live.
    const submitted = await ecommBrandService.submit(owner, draft.id);
    expect(submitted.status).toBe('SUBMITTED');
    expect(submitted.submitted_at).toBeTruthy();
    expect(submitted.live).toBe(false);
    expect(submitted.live_since).toBeNull();

    const mine = await ecommBrandService.listMine(owner);
    expect(mine).toHaveLength(1);
    expect(mine[0].status).toBe('SUBMITTED');
  });

  it('refuses a submit naming only the review steps still owed — never integration', async () => {
    const owner = newOwner();
    const draft = await ecommBrandService.save(owner, null, {
      ...READY,
      documents: [],
      brand_name: 'Half Done',
      contact_email: 'half@done.in',
    });

    // No vendor is connected either, yet only the missing documents are named.
    const refusal = await ecommBrandService.submit(owner, draft.id).catch((err: unknown) => err);
    expect(refusal).toMatchObject({
      message: expect.stringMatching(/cannot be submitted yet — finish: Documents/),
      extensions: { code: 'BAD_REQUEST', missing_steps: ['documents'] },
    });
    expect((refusal as Error).message).not.toMatch(/Integration/);
  });

  it('lets a brand in review settle its shipping, and goes live on approval once integrations are ready', async () => {
    const { userService } = await import('@modules/access/user/user.service');
    const assignSpy = jest.spyOn(userService, 'assignRoles').mockResolvedValue(undefined as never);
    const owner = newOwner();
    const draft = await ecommBrandService.save(owner, null, {
      ...READY,
      brand_name: 'Yonex',
      contact_email: 'ops@yonex.in',
    });
    await EcommBrandModel.updateOne({ _id: draft.id }, { $set: { 'integrations.razorpay.connected': true } });

    // ShipRocket is not connected yet — integration is not owed for review.
    const submitted = await ecommBrandService.submit(owner, draft.id);
    expect(submitted.status).toBe('SUBMITTED');

    // The Duncit courier is no longer offered: choosing it is refused and nothing is recorded.
    const refusal = await ecommBrandService.setShippingMode(owner, draft.id, 'DUNCIT_COURIER').catch((err: unknown) => err);
    expect(refusal).toMatchObject({
      message: expect.stringMatching(/The Duncit courier service is no longer offered\. Connect your own ShipRocket account/),
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect((await EcommBrandModel.findById(draft.id).lean())?.shipping_mode).toBeNull();

    // Integration changes are no longer frozen while the brand is in review.
    const chosen = await ecommBrandService.setShippingMode(owner, draft.id, 'OWN_SHIPROCKET');
    expect(chosen.shipping_mode).toBe('OWN_SHIPROCKET');
    expect(chosen.status).toBe('SUBMITTED');
    expect(chosen.live).toBe(false);

    // Razorpay connected + its own ShipRocket connected = ready, so approval puts it live.
    await EcommBrandModel.updateOne({ _id: draft.id }, { $set: { 'integrations.shiprocket.connected': true } });
    const approved = await ecommBrandService.approve(draft.id);
    expect(approved).toMatchObject({ status: 'APPROVED', live: true, integration_waived: false });
    expect(approved.live_since).not.toBeNull();
    assignSpy.mockRestore();
  });

  it('refuses a shipping mode it does not know', async () => {
    const owner = newOwner();
    const draft = await ecommBrandService.save(owner, null, { ...READY, brand_name: 'Acme', contact_email: 'a@acme.com' });
    await expect(ecommBrandService.setShippingMode(owner, draft.id, 'POSTCARD' as never)).rejects.toThrow(
      /Unknown shipping mode/
    );
  });

  it('lets one partner submit multiple brands', async () => {
    const owner = newOwner();
    const a = await ecommBrandService.save(owner, null, { ...READY, brand_name: 'Brand A', contact_email: 'a@x.com' });
    await connectBoth(a.id);
    await ecommBrandService.submit(owner, a.id);
    const b = await ecommBrandService.save(owner, null, { ...READY, brand_name: 'Brand B', contact_email: 'b@x.com' });
    await connectBoth(b.id);
    await ecommBrandService.submit(owner, b.id);

    const mine = await ecommBrandService.listMine(owner);
    expect(mine).toHaveLength(2);
    expect(mine.map((m) => m.brand_name).sort()).toEqual(['Brand A', 'Brand B']);
  });

  it('rejects submitting a brand with no name', async () => {
    const owner = newOwner();
    const draft = await ecommBrandService.save(owner, null, { description: 'desc but no name here' });
    await expect(ecommBrandService.submit(owner, draft.id)).rejects.toThrow(/brand name/i);
  });

  it("rejects editing a brand the user does not own", async () => {
    const owner = newOwner();
    const draft = await ecommBrandService.save(owner, null, { brand_name: 'Mine' });
    await expect(ecommBrandService.save(newOwner(), draft.id, { brand_name: 'Hijack' })).rejects.toThrow(/not found/i);
  });

  it('rejects a brand with reviewer notes', async () => {
    const owner = newOwner();
    const draft = await ecommBrandService.save(owner, null, {
      ...READY,
      brand_name: 'Rejectable',
      contact_email: 'r@b.com',
    });
    await connectBoth(draft.id);
    await ecommBrandService.submit(owner, draft.id);
    const rejected = await ecommBrandService.reject(draft.id, 'Logo resolution too low');
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.reviewer_notes).toBe('Logo resolution too low');
  });

  it('grants USER + ECOMM_MANAGER to the owner on approval (and via the direct grant helper)', async () => {
    // Role assignment is transactional (replica set in prod); the standalone
    // test mongo can't run it, so spy on assignRoles to assert the wiring.
    const { userService } = await import('@modules/access/user/user.service');
    const assignSpy = jest.spyOn(userService, 'assignRoles').mockResolvedValue(undefined as never);
    const owner = newOwner();
    const draft = await ecommBrandService.save(owner, null, {
      ...READY,
      brand_name: 'Approvable',
      contact_email: 'ok@b.com',
    });
    await connectBoth(draft.id);
    await ecommBrandService.submit(owner, draft.id);
    const approved = await ecommBrandService.approve(draft.id, 'Looks great');
    expect(approved.status).toBe('APPROVED');
    expect(assignSpy).toHaveBeenCalledWith(owner, expect.arrayContaining(['USER', 'ECOMM_MANAGER']));

    // The meeting-approval path grants the same role set directly.
    assignSpy.mockClear();
    await ecommBrandService.grantEcommRole(owner);
    expect(assignSpy).toHaveBeenCalledWith(owner, expect.arrayContaining(['USER', 'ECOMM_MANAGER']));
    assignSpy.mockRestore();
  });
});

describe('Brands Review inbox (products portal, PRODUCTS_MANAGER)', () => {
  // The products portal admits PRODUCTS_MANAGER only (app-config requiredRoles),
  // and its /ecomm/brands inbox reads ecommBrandsTable + ecommBrand and decides
  // with approveEcommBrand/rejectEcommBrand. If that role loses BRAND_REVIEW the
  // whole inbox 403s and a partner's SUBMITTED brand is invisible again.
  const asProducts = () => makeContext({ roles: ['PRODUCTS_MANAGER'] });

  const seedSubmitted = async (brandName: string) => {
    const brand = await EcommBrandModel.create({
      ...READY,
      owner_user_id: new Types.ObjectId(),
      brand_name: brandName,
      status: 'SUBMITTED',
      submitted_at: new Date(),
      contact_email: `${brandName.toLowerCase().replaceAll(' ', '-')}@x.com`,
    });
    await connectBoth(brand._id);
    return String(brand._id);
  };

  it('lists a partner-submitted brand and reads it back', async () => {
    const id = await seedSubmitted('Inbox Co');
    await EcommBrandModel.create({
      owner_user_id: new Types.ObjectId(),
      brand_name: 'Live Co',
      status: 'APPROVED',
    });
    const Q = ecommBrandResolvers.Query as any;

    // The inbox opens on the SUBMITTED tab, so this is exactly what an admin
    // sees on page load without touching a filter.
    const page = await Q.ecommBrandsTable(
      {},
      { query: { filters: [{ field: 'status', op: 'eq', value: 'SUBMITTED' }] } },
      asProducts()
    );
    expect(page.rows.map((b: any) => b.brand_name)).toEqual(['Inbox Co']);

    // Row click → the detail page reads the same brand at SUBMITTED.
    const one = await Q.ecommBrand({}, { brand_doc_id: id }, asProducts());
    expect(one.status).toBe('SUBMITTED');

    // A role the portal never admits is still refused.
    expect(() => Q.ecommBrandsTable({}, {}, makeContext({ roles: ['USER'] }))).toThrow(
      /access denied/i
    );
  });

  it('approves and rejects, and manages a brand from Catalog', async () => {
    const { userService } = await import('@modules/access/user/user.service');
    const assignSpy = jest.spyOn(userService, 'assignRoles').mockResolvedValue(undefined as never);
    const M = ecommBrandResolvers.Mutation as any;

    const approvable = await seedSubmitted('Approve Co');
    const approved = await M.approveEcommBrand(
      {},
      { brand_doc_id: approvable, notes: 'Docs verified', tags: ['decor'] },
      asProducts()
    );
    expect(approved.status).toBe('APPROVED');

    const rejectable = await seedSubmitted('Reject Co');
    const rejected = await M.rejectEcommBrand(
      {},
      { brand_doc_id: rejectable, notes: 'GSTIN does not match the PAN' },
      asProducts()
    );
    expect(rejected.status).toBe('REJECTED');
    expect(rejected.reviewer_notes).toBe('GSTIN does not match the PAN');

    // Catalog > Brands > Manage: edit, commission and visibility, no approvals.
    const edited = await M.adminUpdateEcommBrand(
      {},
      { brand_doc_id: approvable, input: { tagline: 'Handmade at home' } },
      asProducts()
    );
    expect(edited.tagline).toBe('Handmade at home');
    expect(edited.status).toBe('APPROVED'); // omitting `status` never re-decides

    const priced = await M.setBrandCommission(
      {},
      { brand_doc_id: approvable, product_commission_pct: 11 },
      asProducts()
    );
    expect(priced.product_commission_pct).toBe(11);

    const hidden = await M.setEcommBrandActive(
      {},
      { brand_doc_id: approvable, active: false },
      asProducts()
    );
    expect(hidden.is_active).toBe(false);
    assignSpy.mockRestore();
  });
});

describe('ecommBrand table queries (shared table engine)', () => {
  it('serves ecommBrandsTable with search, filters, sort and paging', async () => {
    const owner = new Types.ObjectId();
    await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'Alpha Attire', city: 'Delhi', status: 'APPROVED', contact_person: 'Asha' });
    await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'Beta Bags', city: 'Mumbai', status: 'SUBMITTED', contact_person: 'Bala' });
    await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'Gamma Goods', city: 'Delhi', status: 'DRAFT', is_active: false });

    // Plain envelope with the default sort (created_at desc) and clamp defaults.
    const all = await ecommBrandService.table();
    expect(all.total).toBe(3);
    expect(all.rows.map((b) => b.brand_name)).toEqual(['Gamma Goods', 'Beta Bags', 'Alpha Attire']);
    expect(all.page).toBe(1);
    expect(all.page_size).toBe(25);

    // Search spans brand_name and contact_person.
    const byPerson = await ecommBrandService.table({ search: 'bala' });
    expect(byPerson.rows.map((b) => b.brand_name)).toEqual(['Beta Bags']);

    // Enum + boolean filters narrow (old UI's status select + active toggle).
    const approved = await ecommBrandService.table({
      filters: [{ field: 'status', op: 'eq', value: 'APPROVED' }],
    });
    expect(approved.rows.map((b) => b.brand_name)).toEqual(['Alpha Attire']);
    const inactive = await ecommBrandService.table({
      filters: [{ field: 'is_active', op: 'is_false' }],
    });
    expect(inactive.rows.map((b) => b.brand_name)).toEqual(['Gamma Goods']);

    // Allowlisted sort + paging.
    const sorted = await ecommBrandService.table({ sort_by: 'brand_name', sort_dir: 'asc' });
    expect(sorted.rows.map((b) => b.brand_name)).toEqual(['Alpha Attire', 'Beta Bags', 'Gamma Goods']);
    const page2 = await ecommBrandService.table({ sort_by: 'brand_name', sort_dir: 'asc', page: 2, page_size: 1 });
    expect(page2.rows.map((b) => b.brand_name)).toEqual(['Beta Bags']);
    expect(page2.total).toBe(3);
    expect(page2.page).toBe(2);
    expect(page2.page_size).toBe(1);
  });

  it('myEcommBrandsTable is scoped to the caller and ignores scope-breaking filters', async () => {
    const a = new Types.ObjectId();
    const b = new Types.ObjectId();
    await EcommBrandModel.create({ owner_user_id: a, brand_name: 'Mine One' });
    await EcommBrandModel.create({ owner_user_id: a, brand_name: 'Mine Two' });
    await EcommBrandModel.create({ owner_user_id: b, brand_name: 'Theirs' });

    // Default sort = updated_at desc (newest brand first).
    const mine = await ecommBrandService.myTable(String(a));
    expect(mine.total).toBe(2);
    expect(mine.rows.map((x) => x.brand_name)).toEqual(['Mine Two', 'Mine One']);

    const theirs = await ecommBrandService.myTable(String(b));
    expect(theirs.rows.map((x) => x.brand_name)).toEqual(['Theirs']);

    // owner_user_id is not allowlisted — a hostile filter is dropped and user A
    // can NEVER pull user B's brands through the table query.
    const hostile = await ecommBrandService.myTable(String(a), {
      filters: [{ field: 'owner_user_id', op: 'eq', value: String(b) }],
    });
    expect(hostile.total).toBe(2);
    expect(hostile.rows.every((x) => x.owner_user_id === String(a))).toBe(true);
  });

  it('marketplaceBrandsTable hides deactivated brands and defaults to APPROVED', async () => {
    const owner = new Types.ObjectId();
    await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'Live', status: 'APPROVED', is_active: true });
    await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'Hidden', status: 'APPROVED', is_active: false });
    await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'Pending', status: 'SUBMITTED', is_active: true });

    // No status filter → APPROVED default (mirrors marketplaceBrands' `status ?? 'APPROVED'`).
    const dflt = await ecommBrandService.marketplaceTable();
    expect(dflt.rows.map((b) => b.brand_name)).toEqual(['Live']);

    // An explicit status filter replaces the default…
    const submitted = await ecommBrandService.marketplaceTable({
      filters: [{ field: 'status', op: 'eq', value: 'SUBMITTED' }],
    });
    expect(submitted.rows.map((b) => b.brand_name)).toEqual(['Pending']);

    // …but the active-only storefront gate always holds.
    const approvedExplicit = await ecommBrandService.marketplaceTable({
      filters: [{ field: 'status', op: 'eq', value: 'APPROVED' }],
    });
    expect(approvedExplicit.rows.map((b) => b.brand_name)).toEqual(['Live']);
  });
});

describe('brand-level product commission (Onboarded E-Commerce Brands console)', () => {
  const newOwner = () => new Types.ObjectId().toString();

  it('sets, validates, and exposes the brand commission override', async () => {
    const draft = await ecommBrandService.save(newOwner(), null, {
      brand_name: 'Override Co',
      description: 'Brand with a custom commission.',
      contact_email: 'oc@x.com',
    });
    expect(draft.product_commission_pct).toBe(0); // inherit by default

    const updated = await ecommBrandService.setCommission(draft.id, 12.5);
    expect(updated.product_commission_pct).toBe(12.5);

    await expect(ecommBrandService.setCommission(draft.id, 101)).rejects.toThrow(/0 and 100/);
    await expect(ecommBrandService.setCommission(draft.id, -1)).rejects.toThrow(/0 and 100/);
    await expect(ecommBrandService.setCommission(draft.id, Number.NaN)).rejects.toThrow(/0 and 100/);
    await expect(
      ecommBrandService.setCommission(new Types.ObjectId().toString(), 10)
    ).rejects.toThrow(/not found/i);
  });

  it('setBrandCommission mutation is gated to onboarding/admin/finance roles', async () => {
    const draft = await ecommBrandService.save(newOwner(), null, {
      brand_name: 'Gated Co',
      description: 'Role gating test brand.',
      contact_email: 'gc@x.com',
    });
    const M = ecommBrandResolvers.Mutation as any;
    // The resolver gate throws synchronously (non-async arrow).
    expect(() =>
      M.setBrandCommission({}, { brand_doc_id: draft.id, product_commission_pct: 9 }, makeContext({ roles: ['USER'] }))
    ).toThrow(/access denied/i);
    const asOnboarding = await M.setBrandCommission(
      {},
      { brand_doc_id: draft.id, product_commission_pct: 9 },
      makeContext({ roles: ['ONBOARDING_MANAGER'] })
    );
    expect(asOnboarding.product_commission_pct).toBe(9);
    const asFinance = await M.setBrandCommission(
      {},
      { brand_doc_id: draft.id, product_commission_pct: 7 },
      makeContext({ roles: ['FINANCE_MANAGER'] })
    );
    expect(asFinance.product_commission_pct).toBe(7);
  });
});

describe('brand deactivate + developer hard-delete', () => {
  it('toggles active and hides deactivated brands from an activeOnly list only', async () => {
    const owner = new Types.ObjectId();
    await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'On', status: 'APPROVED', is_active: true });
    const off = await EcommBrandModel.create({ owner_user_id: owner, brand_name: 'Off', status: 'APPROVED', is_active: true });

    const toggled = await ecommBrandService.setActive(String(off._id), false);
    expect(toggled.is_active).toBe(false);

    const activeOnly = await ecommBrandService.list({ status: 'APPROVED', activeOnly: true });
    expect(activeOnly.map((b) => b.brand_name)).toEqual(['On']);
    expect(await ecommBrandService.list({ status: 'APPROVED' })).toHaveLength(2);
  });

  it('blocks brand delete while it has products, then deletes when clean', async () => {
    const brand = await EcommBrandModel.create({ owner_user_id: new Types.ObjectId(), brand_name: 'Del', status: 'APPROVED' });
    const bid = String(brand._id);
    const product = await InventoryProductModel.create({
      product_name: 'P', sku: 'DELBRAND1', unit_cost: 10, brand_id: brand._id, ownership: 'BRAND',
    });
    await expect(ecommBrandService.deleteBrand(bid)).rejects.toThrow(/still has 1 product/i);

    await InventoryProductModel.deleteOne({ _id: product._id });
    expect(await ecommBrandService.deleteBrand(bid)).toBe(true);
    expect(await EcommBrandModel.findById(bid)).toBeNull();
  });

  it('deleteEcommBrand is developer-gated and re-verifies the caller password', async () => {
    const brand = await EcommBrandModel.create({ owner_user_id: new Types.ObjectId(), brand_name: 'Guarded', status: 'APPROVED' });
    const bid = String(brand._id);
    const M = ecommBrandResolvers.Mutation as any;

    // Non-developer → access denied before any password check.
    await expect(
      M.deleteEcommBrand({}, { brand_doc_id: bid, email: 'x@x.com', password: 'p' }, makeContext({ roles: ['ONBOARDING_MANAGER'] }))
    ).rejects.toThrow(/access denied/i);

    const dev = await UserModel.create({
      auth: { email: 'brand-dev@x.com', password: await bcrypt.hash('secret', 10) },
      profile: { first_name: 'Dev' },
    });
    const ctx = makeContext({ id: String(dev._id), roles: ['DEVELOPERS_MANAGER'] });

    // Wrong password → rejected, brand survives.
    await expect(
      M.deleteEcommBrand({}, { brand_doc_id: bid, email: 'brand-dev@x.com', password: 'nope' }, ctx)
    ).rejects.toThrow(/password is incorrect/i);
    expect(await EcommBrandModel.findById(bid)).not.toBeNull();

    // Correct email + password → deleted.
    expect(await M.deleteEcommBrand({}, { brand_doc_id: bid, email: 'brand-dev@x.com', password: 'secret' }, ctx)).toBe(true);
    expect(await EcommBrandModel.findById(bid)).toBeNull();
  });
});

describe('the brand GSTIN', () => {
  it('is stored upper-cased, refused when malformed, and one saved before the check never blocks a save', async () => {
    const owner = new Types.ObjectId().toString();
    const draft = await ecommBrandService.save(owner, null, { brand_name: 'Taxed', gstin: ' 29aabca1234f1zp ' });
    expect(draft.gstin).toBe('29AABCA1234F1ZP');
    await expect(ecommBrandService.save(owner, draft.id, { gstin: '29AABCA' })).rejects.toThrow('valid 15-character GSTIN');

    await EcommBrandModel.updateOne({ _id: draft.id }, { $set: { gstin: 'OLD-VALUE' } });
    const resaved = await ecommBrandService.save(owner, draft.id, { gstin: 'OLD-VALUE', tagline: 'Still saves' });
    expect(resaved).toMatchObject({ gstin: 'OLD-VALUE', tagline: 'Still saves' });
    expect((await ecommBrandService.save(owner, draft.id, { gstin: '' })).gstin).toBe('');
  });
});
