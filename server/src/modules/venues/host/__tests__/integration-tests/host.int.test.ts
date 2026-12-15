import { Types } from 'mongoose';
import { hostService } from '../../host.service';
import { HostModel } from '../../host.model';
import { redactHostIdentity } from '../../host.redact';
import { PodModel } from '@modules/pods/pod/pod.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { UserModel } from '@modules/access/user/user.model';

/** Seed a Super → Category → Sub chain; returns the three ids. */
async function seedCategoryTree(prefix: string) {
  const superCat = await CategoryModel.create({ name: `${prefix} Super`, slug: `${prefix}-super`, level: 'SUPER', parent_id: null });
  const category = await CategoryModel.create({ name: `${prefix} Cat`, slug: `${prefix}-cat`, level: 'CATEGORY', parent_id: superCat._id });
  const sub = await CategoryModel.create({ name: `${prefix} Sub`, slug: `${prefix}-sub`, level: 'SUB', parent_id: category._id });
  return {
    super_category_id: String(superCat._id),
    category_id: String(category._id),
    sub_category_id: String(sub._id),
  };
}

const baseStep = {
  step1: { full_name: 'Asha', email: 'asha@x.com', phone: '+919999999999', dob: '' },
  step2: { aadhar_number: '123456789012', pan_number: 'ABCDE1234F', passport_photo_url: 'https://i/p.jpg' },
  step3: { police_verification_url: 'https://i/pv.jpg', full_address: 'Somewhere nice' },
};

const userId = new Types.ObjectId().toString();
const yearsAgo = (y: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - y);
  return d.toISOString();
};

describe('hostService integration', () => {
  it('returns null/empty when there is no host application', async () => {
    expect(await hostService.getMine(userId)).toBeNull();
    expect(await hostService.list()).toEqual([]);
  });

  it('walks the multi-step host flow to SUBMITTED', async () => {
    const s1 = await hostService.submitStep1(userId, {
      full_name: 'Asha',
      email: 'asha@x.com',
      phone: '+919999999999',
      dob: yearsAgo(28),
    });
    expect(s1.step_completed).toBe(1);

    const s2 = await hostService.submitStep2(userId, { aadhar_number: '1234', pan_number: 'ABCDE1234F', passport_photo_url: 'https://i/p.jpg' });
    expect(s2.step_completed).toBe(2);

    const s3 = await hostService.submitStep3(userId, { police_verification_url: 'https://i/pv.jpg', full_address: 'Somewhere' });
    expect(s3.step_completed).toBe(3);

    const fin = await hostService.submitFinal(userId);
    expect(fin.status).toBe('SUBMITTED');
  });

  it('validates date of birth and step ordering', async () => {
    const u = new Types.ObjectId().toString();
    await expect(
      hostService.submitStep1(u, { full_name: 'X', email: 'x@x.com', phone: '1', dob: 'not-a-date' })
    ).rejects.toThrow(/valid date of birth/i);
    await expect(
      hostService.submitStep1(u, { full_name: 'X', email: 'x@x.com', phone: '1', dob: yearsAgo(10) })
    ).rejects.toThrow(/age must be between/i);
    await expect(
      hostService.submitStep2(new Types.ObjectId().toString(), {})
    ).rejects.toThrow(/complete personal details first/i);
  });

  it('rejects an application', async () => {
    const h = await HostModel.create({ user_id: userId, full_name: 'Asha' });
    const rejected = await hostService.reject(String(h._id), 'Incomplete');
    expect(rejected.status).toBe('REJECTED');
    expect(await HostModel.countDocuments()).toBe(1);
  });

  it('appends a category from an approved request and dedupes by request_no', async () => {
    const u = new Types.ObjectId().toString();
    await HostModel.create({ user_id: u, full_name: 'Cat Host', status: 'APPROVED' });
    const superId = new Types.ObjectId();
    const categoryId = new Types.ObjectId();
    const subId = new Types.ObjectId();
    const mapping = {
      super_category_id: superId,
      category_id: categoryId,
      sub_category_id: subId,
      super_category_name: 'For You',
      category_name: 'Sports',
      sub_category_name: 'Badminton',
      request_no: 'HOSTREQ-000001',
    };

    const after = await hostService.addCategoryFromRequest(u, mapping);
    expect(after.host_categories).toHaveLength(1);
    expect(after.host_categories[0]).toMatchObject({
      super_category_id: String(superId),
      category_id: String(categoryId),
      sub_category_id: String(subId),
      super_category_name: 'For You',
      category_name: 'Sports',
      sub_category_name: 'Badminton',
      request_no: 'HOSTREQ-000001',
    });

    // Idempotent: re-applying the same request_no does not duplicate.
    const again = await hostService.addCategoryFromRequest(u, mapping);
    expect(again.host_categories).toHaveLength(1);

    /*
      Nor does a SECOND request for a category they already hold. Identity is
      the Super/Category/Sub triple as well as the request_no — a host holds a
      category once, however many routes said so — and the entry that stays is
      the first one, whose request_no records how they actually earned it.
    */
    const reapproved = await hostService.addCategoryFromRequest(u, {
      ...mapping,
      request_no: 'HOSTREQ-000002',
    });
    expect(reapproved.host_categories).toHaveLength(1);
    expect(reapproved.host_categories[0].request_no).toBe('HOSTREQ-000001');

    // A different category does add a second mapping.
    const second = await hostService.addCategoryFromRequest(u, {
      ...mapping,
      sub_category_id: new Types.ObjectId(),
      sub_category_name: 'Table Tennis',
      request_no: 'HOSTREQ-000003',
    });
    expect(second.host_categories).toHaveLength(2);
  });

  it('admin edits multi-category assignments: validates, denormalizes names, dedupes, preserves request_no', async () => {
    const a = await seedCategoryTree('alpha');
    const b = await seedCategoryTree('beta');
    // Host already holds category A from an approved request.
    const h = await HostModel.create({
      user_id: new Types.ObjectId(),
      full_name: 'Multi Host',
      status: 'APPROVED',
      host_categories: [{
        super_category_id: new Types.ObjectId(a.super_category_id),
        category_id: new Types.ObjectId(a.category_id),
        sub_category_id: new Types.ObjectId(a.sub_category_id),
        super_category_name: 'stale', category_name: 'stale', sub_category_name: 'stale',
        request_no: 'HOSTREQ-000009',
      }],
    });

    // Admin keeps A and adds B (a second super-category) — plus a duplicate B.
    const updated = await hostService.adminUpdate(String(h._id), {
      ...baseStep,
      categories: [a, b, b],
    });
    expect(updated.host_categories).toHaveLength(2);
    const byRequest = updated.host_categories.find((c: any) => c.request_no === 'HOSTREQ-000009');
    // Existing category keeps its request linkage AND gets fresh denormalized names.
    expect(byRequest).toMatchObject({ sub_category_id: a.sub_category_id, sub_category_name: 'alpha Sub' });
    // Admin-added category has no request linkage and correct names.
    const added = updated.host_categories.find((c: any) => c.sub_category_id === b.sub_category_id);
    expect(added).toMatchObject({ request_no: '', super_category_name: 'beta Super', category_name: 'beta Cat', sub_category_name: 'beta Sub' });
  });

  // The admin Roles dialog only wants to set categories. adminUpdate demands the
  // whole step1/2/3 payload, so it would have to round-trip every other field —
  // and clobber anything its query missed. This path touches nothing else.
  it('sets categories on their own, leaving the rest of the host untouched', async () => {
    const a = await seedCategoryTree('epsilon');
    const userId = new Types.ObjectId();
    const h = await HostModel.create({
      user_id: userId,
      full_name: 'Solo Host',
      email: 'solo@duncit.test',
      phone: '+919999999999',
      status: 'APPROVED',
    });

    const updated = await hostService.adminSetCategories(String(h._id), [a]);
    expect(updated.host_categories).toHaveLength(1);
    expect(updated.host_categories[0]).toMatchObject({
      sub_category_id: a.sub_category_id,
      sub_category_name: 'epsilon Sub',
    });
    // Everything the dialog never sent survives.
    expect(updated.full_name).toBe('Solo Host');
    expect(updated.email).toBe('solo@duncit.test');
    expect(updated.status).toBe('APPROVED');

    // And the admin can find that profile from the user id alone.
    const found = await hostService.getByUser(String(userId));
    expect(found?.id).toBe(String(h._id));
    // A user who never onboarded simply has no profile — not an error.
    expect(await hostService.getByUser(String(new Types.ObjectId()))).toBeNull();
    expect(await hostService.getByUser('not-an-id')).toBeNull();
  });

  it('rejects an invalid category triple (broken parent chain) on admin update', async () => {
    const a = await seedCategoryTree('gamma');
    const b = await seedCategoryTree('delta');
    const h = await HostModel.create({ user_id: new Types.ObjectId(), full_name: 'Bad Cat', status: 'APPROVED' });
    await expect(
      hostService.adminUpdate(String(h._id), {
        ...baseStep,
        // sub of B under category of A — parent chain doesn't line up.
        categories: [{ super_category_id: a.super_category_id, category_id: a.category_id, sub_category_id: b.sub_category_id }],
      })
    ).rejects.toThrow(/valid sub category/i);
  });

  it('leaves categories untouched when the admin update omits them', async () => {
    const a = await seedCategoryTree('epsilon');
    const h = await HostModel.create({
      user_id: new Types.ObjectId(),
      full_name: 'Keep Cat',
      status: 'APPROVED',
      host_categories: [{
        super_category_id: new Types.ObjectId(a.super_category_id),
        category_id: new Types.ObjectId(a.category_id),
        sub_category_id: new Types.ObjectId(a.sub_category_id),
        super_category_name: 'X', category_name: 'Y', sub_category_name: 'Z', request_no: 'HOSTREQ-1',
      }],
    });
    const updated = await hostService.adminUpdate(String(h._id), baseStep);
    expect(updated.host_categories).toHaveLength(1);
    expect(updated.host_categories[0].request_no).toBe('HOSTREQ-1');
  });

  it('throws when adding a category to a missing host', async () => {
    await expect(
      hostService.addCategoryFromRequest(new Types.ObjectId().toString(), {
        super_category_id: null,
        category_id: null,
        sub_category_id: null,
        super_category_name: '',
        category_name: '',
        sub_category_name: '',
        request_no: 'X',
      })
    ).rejects.toThrow(/host not found/i);
  });

  it('hides deactivated hosts from an activeOnly list and blocks delete while pods exist', async () => {
    await HostModel.create({ user_id: new Types.ObjectId(), full_name: 'On', status: 'APPROVED', is_active: true });
    await HostModel.create({ user_id: new Types.ObjectId(), full_name: 'Off', status: 'APPROVED', is_active: false });

    const activeOnly = await hostService.list({ status: 'APPROVED', activeOnly: true });
    expect(activeOnly.map((h) => h.full_name)).toEqual(['On']);

    const host = await HostModel.create({ user_id: new Types.ObjectId(), full_name: 'Del', status: 'APPROVED' });
    const pod = await PodModel.create({
      pod_id: 'hp1', pod_title: 'P', pod_hosts_id: [host.user_id], club_id: new Types.ObjectId(),
      pod_description: 'd', pod_date_time: new Date(), pod_type: 'FREE',
    });
    await expect(hostService.deleteHost(String(host._id))).rejects.toThrow(/still hosts/i);

    await PodModel.updateOne({ _id: pod._id }, { deleted_at: new Date() });
    expect(await hostService.deleteHost(String(host._id))).toBe(true);
    expect(await HostModel.findById(host._id)).toBeNull();
  });
});

describe('adminCreate (Add Host in the hosts console)', () => {
  it('creates a host for an account that has none', async () => {
    const target = new Types.ObjectId().toString();
    const created = await hostService.adminCreate({ targetUserId: target, ...baseStep, submit: true });
    expect(created.full_name).toBe('Asha');
    expect(created.status).toBe('SUBMITTED');
    expect(await HostModel.countDocuments({ user_id: new Types.ObjectId(target) })).toBe(1);
  });

  it('refuses an account that already has a host profile and leaves that host untouched', async () => {
    const existing = await HostModel.create({ user_id: new Types.ObjectId(), full_name: 'Original', status: 'APPROVED' });

    await expect(
      hostService.adminCreate({ targetUserId: String(existing.user_id), ...baseStep, submit: true })
    ).rejects.toMatchObject({
      message: 'This account already has a host profile',
      extensions: { code: 'BAD_USER_INPUT' },
    });

    const after = await HostModel.findById(existing._id).lean();
    expect(after?.full_name).toBe('Original');
    expect(after?.status).toBe('APPROVED');
  });

  it('refuses a malformed account id before touching the collection', async () => {
    await expect(hostService.adminCreate({ targetUserId: 'not-an-id', ...baseStep })).rejects.toThrow('Invalid user');
  });
});

describe('host commission enrichment (Onboarded Hosts console)', () => {
  it('exposes the per-host commission override and venue-offer pricing switches only on the gated queries', async () => {
    const user = await UserModel.create({
      auth: { email: 'commission-host@x.com' },
      profile: { first_name: 'Meera' },
      finance: { host_commission_pct: 12.5, venue_gst_inclusive: false },
    });
    const noOverride = await UserModel.create({
      auth: { email: 'default-host@x.com' },
      profile: { first_name: 'Dev' },
    });
    const h1 = await HostModel.create({ user_id: user._id, full_name: 'Meera', status: 'APPROVED' });
    await HostModel.create({ user_id: noOverride._id, full_name: 'Dev', status: 'APPROVED' });
    // Host row whose user doc has been deleted → falls back to 0 (inherit).
    await HostModel.create({ user_id: new Types.ObjectId(), full_name: 'Ghost', status: 'APPROVED' });

    const gated = await hostService.list({ status: 'APPROVED' }, { withCommission: true });
    const meera = gated.find((r) => r.user_id === String(user._id));
    const dev = gated.find((r) => r.user_id === String(noOverride._id));
    const ghost = gated.find((r) => r.full_name === 'Ghost');
    expect(meera?.host_commission_pct).toBe(12.5);
    expect(dev?.host_commission_pct).toBe(0); // 0 = inherit default
    expect(ghost?.host_commission_pct).toBe(0);
    // The host's own switches; null = follows the venue's, then Finance's default.
    expect(meera).toMatchObject({ venue_gst_inclusive: false, venue_commission_inclusive: null });
    expect(dev).toMatchObject({ venue_gst_inclusive: null, venue_commission_inclusive: null });
    expect(ghost).toMatchObject({ venue_gst_inclusive: null, venue_commission_inclusive: null });

    // publicHosts path (no opts) never leaks the commission or the switches.
    const publicRows = await hostService.list({ status: 'APPROVED' });
    const publicMeera = publicRows.find((r) => r.user_id === String(user._id));
    expect(publicMeera?.host_commission_pct).toBeNull();
    expect(publicMeera).toMatchObject({ venue_gst_inclusive: null, venue_commission_inclusive: null });

    // getById (gated host query) is enriched too.
    const byId = await hostService.getById(String(h1._id));
    expect(byId?.host_commission_pct).toBe(12.5);
    expect(byId?.venue_gst_inclusive).toBe(false);
    expect(await hostService.getById(new Types.ObjectId().toString())).toBeNull();
  });
});

describe('hostsTable (shared table engine)', () => {
  it('serves the hosts table page with search, filters, sort, paging and commission enrichment', async () => {
    const user = await UserModel.create({
      auth: { email: 'table-host@x.com' },
      profile: { first_name: 'Tara' },
      finance: { host_commission_pct: 7 },
    });
    await HostModel.create({ user_id: user._id, full_name: 'Tara Table', email: 'tara@x.com', phone: '+911', status: 'APPROVED' });
    await HostModel.create({ user_id: new Types.ObjectId(), full_name: 'Ben Bench', email: 'ben@x.com', phone: '+922', status: 'SUBMITTED' });
    await HostModel.create({ user_id: new Types.ObjectId(), full_name: 'Cara Chair', email: 'cara@x.com', phone: '+933', status: 'APPROVED', is_active: false });

    // Plain envelope: newest-first default (mirrors list()) + clamp defaults.
    const all = await hostService.table();
    expect(all.total).toBe(3);
    expect(all.rows.map((h) => h.full_name)).toEqual(['Cara Chair', 'Ben Bench', 'Tara Table']);
    expect(all.page).toBe(1);
    expect(all.page_size).toBe(25);

    // Rows carry the commission override like the sibling gated hosts query.
    expect(all.rows.find((h) => h.full_name === 'Tara Table')?.host_commission_pct).toBe(7);
    expect(all.rows.find((h) => h.full_name === 'Ben Bench')?.host_commission_pct).toBe(0);

    // Search spans full_name / email / phone.
    const byEmail = await hostService.table({ search: 'ben@x.com' });
    expect(byEmail.rows.map((h) => h.full_name)).toEqual(['Ben Bench']);
    expect(byEmail.total).toBe(1);

    // Enum + boolean filters narrow.
    const approved = await hostService.table({ filters: [{ field: 'status', op: 'eq', value: 'APPROVED' }] });
    expect(approved.rows.map((h) => h.full_name)).toEqual(['Cara Chair', 'Tara Table']);
    const active = await hostService.table({ filters: [{ field: 'is_active', op: 'is_true' }] });
    expect(active.rows.map((h) => h.full_name)).toEqual(['Ben Bench', 'Tara Table']);

    // Allowlisted sort, then paging keeps total and echoes the clamped page.
    const page2 = await hostService.table({ sort_by: 'full_name', sort_dir: 'asc', page: 2, page_size: 1 });
    expect(page2.rows.map((h) => h.full_name)).toEqual(['Cara Chair']);
    expect(page2.total).toBe(3);
    expect(page2.page).toBe(2);
    expect(page2.page_size).toBe(1);
  });
});

describe('Pod Request limits', () => {
  const badInput = expect.objectContaining({ extensions: expect.objectContaining({ code: 'BAD_USER_INPUT' }) });
  const notFound = expect.objectContaining({ extensions: expect.objectContaining({ code: 'NOT_FOUND' }) });

  it('leaves a new host with no admin-set limit and no partner-editable one', async () => {
    const h = await HostModel.create({ user_id: new Types.ObjectId() });
    const pub = await hostService.getById(String(h._id));
    expect(pub).toMatchObject({ venue_requests_limit_override: null });
    expect(pub).not.toHaveProperty('max_venue_requests_per_month');
  });

  it('lets an admin override up to 1000, and clear it with null', async () => {
    const h = await HostModel.create({ user_id: new Types.ObjectId() });
    const id = String(h._id);
    expect(await hostService.setVenueRequestLimitOverride(id, 1000)).toMatchObject({ venue_requests_limit_override: 1000 });
    expect(await hostService.setVenueRequestLimitOverride(id, 0)).toMatchObject({ venue_requests_limit_override: 0 });
    expect(await hostService.setVenueRequestLimitOverride(id, null)).toMatchObject({ venue_requests_limit_override: null });
  });

  it.each([[-1], [1001], [3.5]])('refuses an admin override of %p', async (limit) => {
    const h = await HostModel.create({ user_id: new Types.ObjectId() });
    await expect(hostService.setVenueRequestLimitOverride(String(h._id), limit)).rejects.toEqual(badInput);
  });

  it('refuses an override for a host that does not exist', async () => {
    await expect(hostService.setVenueRequestLimitOverride(new Types.ObjectId().toString(), 5)).rejects.toEqual(notFound);
  });
});

describe('hostService identity documents', () => {
  const make = async () => {
    const user = await UserModel.create({ auth: { email: `docs-${new Types.ObjectId()}@x.com` }, profile: { first_name: 'Ravi' } });
    return String(user._id);
  };

  it('collects all three documents unless one is switched off', async () => {
    const host = await hostService.adminCreate({ targetUserId: await make(), ...baseStep });
    expect(host).toMatchObject({
      aadhar_required: true,
      pan_required: true,
      police_verification_required: true,
      aadhar_image_url: '',
      pan_image_url: '',
    });
  });

  it('stores the card images and switches, and keeps them when an older client omits them', async () => {
    const created = await hostService.adminCreate({
      targetUserId: await make(),
      step1: baseStep.step1,
      step2: { ...baseStep.step2, aadhar_image_url: 'https://i/a.jpg', pan_required: false },
      step3: { ...baseStep.step3, police_verification_required: false },
    });
    expect(created).toMatchObject({ aadhar_image_url: 'https://i/a.jpg', pan_required: false, police_verification_required: false });

    const kept = await hostService.adminUpdate(created.id, baseStep);
    expect(kept).toMatchObject({ aadhar_image_url: 'https://i/a.jpg', pan_required: false, police_verification_required: false });

    const changed = await hostService.adminUpdate(created.id, {
      ...baseStep,
      step2: { ...baseStep.step2, pan_image_url: 'https://i/pan.jpg', pan_required: true },
      step3: { ...baseStep.step3, police_verification_required: true },
    });
    expect(changed).toMatchObject({ pan_image_url: 'https://i/pan.jpg', pan_required: true, police_verification_required: true });
  });

  it('reads a host whose document fields are stored as null as "collect them, none uploaded"', async () => {
    const userId = await make();
    const created = await hostService.adminCreate({ targetUserId: userId, ...baseStep });
    await HostModel.collection.updateOne(
      { _id: new Types.ObjectId(created.id) },
      {
        $set: {
          aadhar_image_url: null,
          pan_image_url: null,
          aadhar_required: null,
          pan_required: null,
          police_verification_required: null,
        },
      },
    );

    expect(await hostService.getById(created.id)).toMatchObject({
      aadhar_image_url: '',
      pan_image_url: '',
      aadhar_required: true,
      pan_required: true,
      police_verification_required: true,
    });
  });

  it('never publishes the card images or the other ID documents', () => {
    const redacted = redactHostIdentity({
      dob: null,
      aadhar_number: '1',
      pan_number: 'P',
      police_verification_url: 'https://i/pv.jpg',
      aadhar_image_url: 'https://i/a.jpg',
      pan_image_url: 'https://i/pan.jpg',
      id_documents: [{ kind: 'VOTER_ID', number: 'ABC1234567', image_url: 'https://i/v.jpg' }],
      bank_account: {},
    } as never) as { aadhar_image_url: string; pan_image_url: string; id_documents: unknown[] };
    expect(redacted.aadhar_image_url).toBe('');
    expect(redacted.pan_image_url).toBe('');
    expect(redacted.id_documents).toEqual([]);
  });

  it('starts a host with no other ID document switched on', async () => {
    const host = await hostService.adminCreate({ targetUserId: await make(), ...baseStep });
    expect(host.id_documents).toEqual([]);
  });

  it('stores the switched-on ID documents cleaned, keeps them when omitted, and clears them with an empty list', async () => {
    const created = await hostService.adminCreate({
      targetUserId: await make(),
      ...baseStep,
      step2: {
        ...baseStep.step2,
        id_documents: [
          { kind: 'VOTER_ID', number: 'abc 123 4567', image_url: 'https://i/v.jpg' },
          { kind: 'PASSPORT', number: 'K1234567' },
        ],
      },
    });
    const both = [
      { kind: 'VOTER_ID', number: 'ABC1234567', image_url: 'https://i/v.jpg' },
      { kind: 'PASSPORT', number: 'K1234567', image_url: '' },
    ];
    expect(created.id_documents).toEqual(both);
    expect((await hostService.adminUpdate(created.id, baseStep))?.id_documents).toEqual(both);

    const { step2: _omitted, ...withoutStep2 } = baseStep;
    expect((await hostService.adminUpdate(created.id, withoutStep2 as typeof baseStep))?.id_documents).toEqual(both);

    const cleared = await hostService.adminUpdate(created.id, { ...baseStep, step2: { ...baseStep.step2, id_documents: [] } });
    expect(cleared?.id_documents).toEqual([]);
  });

  it('refuses an ID document number of the wrong shape and saves nothing', async () => {
    const created = await hostService.adminCreate({ targetUserId: await make(), ...baseStep });
    await expect(
      hostService.adminUpdate(created.id, {
        ...baseStep,
        step2: { ...baseStep.step2, id_documents: [{ kind: 'DRIVING_LICENCE', number: '12345' }] },
      }),
    ).rejects.toThrow('Driving licence number is not valid');
    expect((await hostService.getById(created.id))?.id_documents).toEqual([]);
  });
});
