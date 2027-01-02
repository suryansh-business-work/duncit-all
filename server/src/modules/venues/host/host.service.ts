import { commissionOverride } from '@modules/finance/finance/commissionOverride';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { HostModel, type IHost, type IHostCategory } from './host.model';
import { UserModel } from '@modules/access/user/user.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { MeetingModel } from '@modules/survey/meeting.model';
import { sendEmail } from '@services/email/email.service';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { transitionEntityId } from '@modules/platform/whatsapp/whatsapp.entity';
import { normalizeBankAccountInput, toBankAccountPub, validatedBankAccountInput } from '@modules/finance/finance/bankAccount';
import { inclusionOut } from '@modules/finance/finance/pricingInclusion';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { redactHostIdentity } from './host.redact';
import { toIdDocumentsPub, validatedIdDocuments, type IdDocumentInput } from '@modules/access/verification/idDocument';
import { logs } from '@observability/log';
import { notifyLater } from '@services/notify/notify.service';
import { alertBankAccountChanged, bankAccountChanged } from '@modules/finance/finance/bankAccount.notify';
import { getUrlConfigs } from '@config/url-configs';
import { userContactNumber } from '@utils/contact';
import { toStoredBannerKit } from '@modules/venues/bannerKit/bannerKit.pub';
import { POD_MIN_ADVANCE_DAYS_RANGE } from '@modules/platform/settings/settings.service';

type AddressParts = Partial<
  Record<'line1' | 'line2' | 'landmark' | 'city' | 'state' | 'pincode', string | number | null>
>;

/** The slice of a user document `accountProfileForUser` selects. */
interface AccountProfileSource {
  auth?: { phone?: { extension?: string | null; number?: string | null } | null } | null;
  profile?: { dob?: Date | string | null; address?: AddressParts | null } | null;
}

/** What a Portal Access HOST grant copies onto a new host record. */
interface GrantedHostAccount {
  auth?: { email?: string | null; phone?: { extension?: string | null; number?: string | null } | null } | null;
  profile?: { first_name?: string | null; last_name?: string | null } | null;
}

const fail = (code: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

/** Validates one Super → Category → Sub triple against the shared Category
 * collection (ids exist, levels match, parent chain lines up) and returns the
 * denormalized subdoc — same rules the venue category flow enforces. */
async function normalizeHostCategoryInput(input: any): Promise<Omit<IHostCategory, 'request_no'>> {
  const ids = [input.super_category_id, input.category_id, input.sub_category_id].map(String);
  if (ids.some((id) => !Types.ObjectId.isValid(id))) {
    fail('BAD_USER_INPUT', 'Host category selection is invalid');
  }
  const [superCat, category, subCat] = await Promise.all(ids.map((id) => CategoryModel.findById(id)));
  if (superCat?.level !== 'SUPER') fail('BAD_USER_INPUT', 'Select a valid super category');
  if (category?.level !== 'CATEGORY' || String(category.parent_id) !== String(superCat!._id)) {
    fail('BAD_USER_INPUT', 'Select a valid category under the chosen super category');
  }
  if (subCat?.level !== 'SUB' || String(subCat.parent_id) !== String(category!._id)) {
    fail('BAD_USER_INPUT', 'Select a valid sub category under the chosen category');
  }
  return {
    super_category_id: superCat!._id,
    category_id: category!._id,
    sub_category_id: subCat!._id,
    super_category_name: superCat!.name,
    category_name: category!.name,
    sub_category_name: subCat!.name,
  };
}

/** Normalizes an admin-supplied category list: validates each triple, dedupes
 * by sub-category, and preserves the `request_no` of any triple the host
 * already held (so an admin edit never severs a category's HOSTREQ linkage). */
/**
 * What makes two host categories the same category.
 *
 * The full triple, not the sub alone: a host approved for a whole Super or a
 * whole Category carries no sub id, and keying those on `sub` would collapse
 * every one of them into a single entry.
 */
export function hostCategoryKey(c: {
  super_category_id?: unknown;
  category_id?: unknown;
  sub_category_id?: unknown;
}): string {
  const id = (value: unknown) => (value ? String(value) : '');
  return `${id(c.super_category_id)}|${id(c.category_id)}|${id(c.sub_category_id)}`;
}

/**
 * The same category listed once, keeping the entry that arrived first.
 *
 * First wins because that is the one whose `request_no` records how the host
 * actually earned the category; a later duplicate carries a second request for
 * something they already held.
 */
export function dedupeHostCategories<T extends { super_category_id?: unknown; category_id?: unknown; sub_category_id?: unknown }>(
  categories: readonly T[],
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const category of categories) {
    const key = hostCategoryKey(category);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(category);
  }
  return out;
}

async function normalizeHostCategories(input: any[], existing: IHostCategory[]): Promise<IHostCategory[]> {
  const requestNoBySub = new Map<string, string>();
  for (const c of existing ?? []) {
    if (c.sub_category_id) requestNoBySub.set(String(c.sub_category_id), c.request_no ?? '');
  }
  const seen = new Set<string>();
  const out: IHostCategory[] = [];
  for (const raw of input) {
    const normalized = await normalizeHostCategoryInput(raw);
    const key = String(normalized.sub_category_id);
    if (seen.has(key)) continue; // silently drop duplicate sub-categories
    seen.add(key);
    out.push({ ...normalized, request_no: requestNoBySub.get(key) ?? '' });
  }
  return out;
}

const HOST_DOB_MIN_AGE_YEARS = 18;
const HOST_DOB_MAX_AGE_YEARS = 100;
const HOST_DOB_RANGE_ERROR = `Host age must be between ${HOST_DOB_MIN_AGE_YEARS} and ${HOST_DOB_MAX_AGE_YEARS} years`;

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function shiftYears(date: Date, years: number) {
  const next = new Date(date);
  next.setFullYear(next.getFullYear() + years);
  return next;
}

function parseHostDob(value: unknown) {
  if (!value) return null;
  const raw = value as string;
  const date = new Date(String(raw));
  if (Number.isNaN(date.getTime())) {
    throw new GraphQLError('Enter a valid date of birth', { extensions: { code: 'BAD_USER_INPUT' } });
  }

  const normalized = startOfDay(date);
  const today = startOfDay(new Date());
  const minDate = shiftYears(today, -HOST_DOB_MAX_AGE_YEARS);
  const maxDate = shiftYears(today, -HOST_DOB_MIN_AGE_YEARS);
  if (normalized < minDate || normalized > maxDate) {
    throw new GraphQLError(HOST_DOB_RANGE_ERROR, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return normalized;
}

/**
 * SECURITY: `publicHosts` is an UNAUTHENTICATED discovery query. It used to
 * return the whole Host document, which meant anyone — signed in or not — could
 * read every approved host's Aadhaar number, PAN, bank account, police-
 * verification document, DOB and phone. This strips all of that.
 *
 * What survives is exactly what the discovery UIs actually render (mWeb
 * HostsVenuesPage / PodDetailsPage, mobile HostsVenuesScreen): name, avatar,
 * address, tags, categories. Nothing here is a credential.
 */
const redactForPublic = (h: ReturnType<typeof toPub>) => ({
  ...redactHostIdentity(h),
  email: '',
  phone: '',
  reviewer_notes: '',
  host_commission_pct: null,
  own_venue_commission_override: null,
  venue_gst_inclusive: null,
  venue_commission_inclusive: null,
});

/** An admin's step 2 onto the host; the ID documents are validated, never copied raw. */
const assignStep2 = (h: IHost, step2: ({ id_documents?: IdDocumentInput[] | null } & Record<string, unknown>) | undefined) => {
  const { id_documents, ...rest } = step2 ?? {};
  Object.assign(h, rest);
  if (id_documents) h.id_documents = validatedIdDocuments(id_documents);
};

const toPub = (h: IHost) => ({
  id: String(h._id),
  host_no: h.host_no ?? null,
  user_id: String(h.user_id),
  full_name: h.full_name ?? '',
  email: h.email ?? '',
  phone: h.phone ?? '',
  dob: h.dob ? h.dob.toISOString() : null,
  venue_requests_limit_override: h.venue_requests_limit_override ?? null,
  pod_min_advance_days_override: h.pod_min_advance_days_override ?? null,
  aadhar_number: h.aadhar_number ?? '',
  pan_number: h.pan_number ?? '',
  passport_photo_url: h.passport_photo_url ?? '',
  police_verification_url: h.police_verification_url ?? '',
  aadhar_image_url: h.aadhar_image_url ?? '',
  pan_image_url: h.pan_image_url ?? '',
  aadhar_required: h.aadhar_required ?? true,
  pan_required: h.pan_required ?? true,
  police_verification_required: h.police_verification_required ?? true,
  id_documents: toIdDocumentsPub(h.id_documents),
  full_address: h.full_address ?? '',
  bank_account: toBankAccountPub(h.bank_account),
  tags: h.tags ?? [],
  // Deduped on the way OUT as well as on the way in. Two approval paths write
  // this array and one of them used to key only on request_no, so hosts
  // already carry repeats — and a repeat renders as a second identical chip in
  // Create a Pod, on mWeb and native alike. Cleaning it here fixes every
  // reader at once, and without a migration over live host documents.
  host_categories: dedupeHostCategories(h.host_categories ?? []).map((c) => ({
    super_category_id: c.super_category_id ? String(c.super_category_id) : null,
    category_id: c.category_id ? String(c.category_id) : null,
    sub_category_id: c.sub_category_id ? String(c.sub_category_id) : null,
    super_category_name: c.super_category_name ?? '',
    category_name: c.category_name ?? '',
    sub_category_name: c.sub_category_name ?? '',
    request_no: c.request_no ?? '',
  })),
  // The stored kit; `Host.banner_kit` resolves the prefill and suggestions from it.
  banner_kit: toStoredBannerKit(h.banner_kit),
  step_completed: h.step_completed ?? 0,
  status: h.status,
  is_active: h.is_active ?? true,
  reviewer_notes: h.reviewer_notes ?? '',
  host_commission_pct: null as number | null,
  host_commission_override: null as number | null,
  own_venue_commission_override: null as number | null,
  venue_gst_inclusive: null as boolean | null,
  venue_commission_inclusive: null as boolean | null,
  submitted_at: h.submitted_at ? h.submitted_at.toISOString() : null,
  approved_at: h.approved_at ? h.approved_at.toISOString() : null,
  rejected_at: h.rejected_at ? h.rejected_at.toISOString() : null,
  created_at: h.created_at?.toISOString?.() ?? '',
  updated_at: h.updated_at?.toISOString?.() ?? '',
});

/** Allowlists for the shared table engine (hostsTable — DUNCIT TABLE CONTRACT
 * v1). Onboarded Hosts defaults to newest-first, mirroring list(). */
const HOST_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['host_no', 'full_name', 'email', 'phone'],
  sortFields: {
    host_no: 'host_no',
    full_name: 'full_name',
    email: 'email',
    host_categories: 'host_categories.category_name',
    status: 'status',
    is_active: 'is_active',
    submitted_at: 'submitted_at',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    host_no: { type: 'string' },
    full_name: { type: 'string' },
    email: { type: 'string' },
    host_categories: { path: 'host_categories.category_name', type: 'string' },
    status: { type: 'enum' },
    is_active: { type: 'boolean' },
    submitted_at: { type: 'date' },
    created_at: { type: 'date' },
    // A club names its hosts by ACCOUNT (`Club.hosts`), so the clubs console
    // scopes this table to them with `user_id in [...]`.
    user_id: { type: 'string' },
  },
  defaultSort: { created_at: -1 },
};

async function getOrCreate(userId: string) {
  const uid = new Types.ObjectId(userId);
  let h = await HostModel.findOne({ user_id: uid });
  if (!h) h = await HostModel.create({ user_id: uid });
  return h;
}

// BAD_USER_INPUT, as the Club Admin twin answers "This account is already a Club Admin".
const alreadyHosts = () =>
  new GraphQLError('This account already has a host profile', { extensions: { code: 'BAD_USER_INPUT' } });

/**
 * A NEW, unsaved host row for an admin-created host — never somebody's existing
 * one, which an admin create used to overwrite field by field. Unsaved, so a
 * validation failure before the first save leaves no empty row behind; the
 * unique user_id index still refuses a create racing this one at save time.
 */
async function newHostFor(userId: string) {
  if (!Types.ObjectId.isValid(userId)) {
    throw new GraphQLError('Invalid user', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const uid = new Types.ObjectId(userId);
  if (await HostModel.exists({ user_id: uid })) throw alreadyHosts();
  return new HostModel({ user_id: uid });
}

async function assignApprovedHostRole(userId: Types.ObjectId) {
  const { userService } = await import('@modules/access/user/user.service');
  const u: any = await UserModel.findById(userId).select('metadata.role_keys');
  const current = new Set<string>((u?.metadata?.role_keys ?? []) as string[]);
  current.add('USER');
  current.add('HOST');
  await userService.assignRoles(String(userId), Array.from(current));
}

/** The host's own account, with only the fields a WhatsApp send reads: the
 * number lives on the user, never on the host document. */
const waRecipient = (userId: Types.ObjectId) =>
  UserModel.findById(userId).select('auth.phone communication.whatsapp').lean();

/** Strip a single role from a user (used on host hard-delete). No-op if the
 * user is gone or never held the role. */
async function removeUserRole(userId: string, role: string) {
  const u: any = await UserModel.findById(userId).select('metadata.role_keys');
  const roles = (u?.metadata?.role_keys ?? []) as string[];
  if (!u || !roles.includes(role)) return;
  const { userService } = await import('@modules/access/user/user.service');
  await userService.assignRoles(userId, roles.filter((r) => r !== role));
}

/** Attach each host's Duncit commission override (User.finance, 0 = inherit)
 * and venue-offer pricing switches (null = follow the venue's, then Finance's)
 * — only for the gated admin/onboarding queries, never for publicHosts. */
async function withCommission(rows: ReturnType<typeof toPub>[]) {
  if (rows.length === 0) return rows;
  const users = await UserModel.find({ _id: { $in: rows.map((r) => r.user_id) } }).select(
    'finance.host_commission_pct finance.host_commission_zero finance.own_venue_commission_pct finance.venue_gst_inclusive finance.venue_commission_inclusive'
  );
  const byId = new Map(users.map((u: any) => [String(u._id), u.finance]));
  return rows.map((r) => {
    const finance = byId.get(r.user_id);
    const host_commission_pct = finance?.host_commission_pct ?? 0;
    const host_commission_override = commissionOverride(host_commission_pct, finance?.host_commission_zero);
    const own_venue_commission_override = finance?.own_venue_commission_pct ?? null;
    return { ...r, host_commission_pct, host_commission_override, own_venue_commission_override, ...inclusionOut(finance) };
  });
}

export const hostService = {
  async getMine(userId: string) {
    const h = await HostModel.findOne({ user_id: new Types.ObjectId(userId) });
    return h ? toPub(h) : null;
  },
  /** An admin looking up the host profile behind a user. Null is a real answer:
   * granting the HOST role does not create a profile, so a user can hold the
   * role with nothing to attach categories to. */
  async getByUser(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return null;
    const h = await HostModel.findOne({ user_id: new Types.ObjectId(userId) });
    return h ? toPub(h) : null;
  },
  async list(
    filter?: { status?: string; activeOnly?: boolean },
    opts?: { withCommission?: boolean; redacted?: boolean }
  ) {
    const q: any = {};
    if (filter?.status) q.status = filter.status;
    // publicHosts passes activeOnly so deactivated hosts drop off discovery;
    // the onboarding list keeps showing them (to reactivate).
    if (filter?.activeOnly) q.is_active = { $ne: false };
    const docs = await HostModel.find(q).sort({ created_at: -1 });
    const rows = docs.map(toPub);
    // Never hand onboarding PII to an unauthenticated caller.
    if (opts?.redacted) return rows.map(redactForPublic);
    return opts?.withCommission ? withCommission(rows) : rows;
  },
  /** Server-side table page (admin/onboarding hostsTable) — rows carry the
   * per-host commission override exactly like the sibling gated hosts query. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IHost>(
      HostModel,
      {},
      input,
      HOST_TABLE_CONFIG
    );
    return { rows: await withCommission(docs.map(toPub)), total, page, page_size };
  },
  async getById(id: string) {
    const h = await HostModel.findById(id);
    if (!h) return null;
    const [row] = await withCommission([toPub(h)]);
    return row ?? null;
  },
  async submitStep1(userId: string, input: any) {
    const h = await getOrCreate(userId);
    h.full_name = input.full_name;
    h.email = input.email;
    h.phone = input.phone;
    h.dob = parseHostDob(input.dob);
    if (h.step_completed < 1) h.step_completed = 1;
    if (h.status === 'REJECTED') h.status = 'DRAFT';
    await h.save();
    return toPub(h);
  },
  async submitStep2(userId: string, input: any) {
    const h = await getOrCreate(userId);
    if (h.step_completed < 1) {
      throw new GraphQLError('Complete personal details first', { extensions: { code: 'BAD_REQUEST' } });
    }
    h.aadhar_number = input.aadhar_number;
    h.pan_number = input.pan_number;
    h.passport_photo_url = input.passport_photo_url;
    if (h.step_completed < 2) h.step_completed = 2;
    await h.save();
    return toPub(h);
  },
  async submitStep3(userId: string, input: any) {
    const h = await getOrCreate(userId);
    if (h.step_completed < 2) {
      throw new GraphQLError('Complete identity step first', { extensions: { code: 'BAD_REQUEST' } });
    }
    h.police_verification_url = input.police_verification_url;
    h.full_address = input.full_address;
    // A plain copy: the subdocument itself is replaced by the write below.
    const previousBank = normalizeBankAccountInput(h.bank_account ?? {});
    if (input.bank_account !== undefined) h.bank_account = validatedBankAccountInput(input.bank_account, previousBank) as any;
    if (input.tags !== undefined) h.tags = input.tags;
    if (h.step_completed < 3) h.step_completed = 3;
    await h.save();
    if (h.status === 'APPROVED' && bankAccountChanged(previousBank, h.bank_account)) {
      await alertBankAccountChanged({
        audience: 'HOST',
        recordId: h.id,
        userId: h.user_id,
        name: h.full_name ?? '',
        email: h.email ?? '',
        account: h.bank_account,
      });
    }
    return toPub(h);
  },
  async submitFinal(userId: string) {
    const h = await getOrCreate(userId);
    if (h.step_completed < 3) {
      throw new GraphQLError('Complete all steps first', { extensions: { code: 'BAD_REQUEST' } });
    }
    h.step_completed = 4;
    h.status = 'SUBMITTED';
    h.submitted_at = new Date();
    await h.save();
    return toPub(h);
  },
  async withdrawMine(userId: string) {
    const h = await HostModel.findOne({ user_id: new Types.ObjectId(userId) });
    if (!h) throw new GraphQLError('Host application not found', { extensions: { code: 'NOT_FOUND' } });
    if (h.status === 'APPROVED') {
      throw new GraphQLError('Approved host applications cannot be withdrawn', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    h.status = 'DRAFT';
    h.submitted_at = null;
    h.rejected_at = null;
    h.reviewer_notes = '';
    h.step_completed = Math.min(h.step_completed ?? 0, 3);
    await h.save();
    return toPub(h);
  },
  async approve(id: string, notes?: string, tags?: string[]) {
    const h = await HostModel.findById(id);
    if (!h) throw new GraphQLError('Host not found', { extensions: { code: 'NOT_FOUND' } });
    // Re-approving an approved host is how an admin edits notes and tags, so it
    // stays allowed — but the welcome only goes out on the transition. The
    // message carries no entity, so nothing downstream can spot the duplicate.
    const wasApproved = h.status === 'APPROVED';
    h.status = 'APPROVED';
    h.approved_at = new Date();
    h.reviewer_notes = notes ?? h.reviewer_notes;
    if (tags) h.tags = tags.map((tag) => tag.trim()).filter(Boolean);
    await h.save();
    await assignApprovedHostRole(h.user_id);
    if (!wasApproved) {
      // Both channels off one array of values: the WhatsApp campaign and the
      // `host-onboarding-approved` email say the same thing about the same
      // approval, so neither can drift from the other (rule 34).
      const { partnersUrl } = await getUrlConfigs();
      await notifyLater({
        event: 'HOST_ONBOARDING_APPROVED',
        entityId: transitionEntityId(h.id, h.approved_at),
        user: await waRecipient(h.user_id),
        name: h.full_name,
        params: [h.full_name, h.email],
        email: h.email,
        vars: { portal_url: partnersUrl },
      });
    }
    return toPub(h);
  },
  /**
   * The Review step's Reject on the Onboarded page.
   *
   * On the transition it tells the applicant on both channels — the
   * `host_onboarding_rejection` campaign and the `host-onboarding-rejected`
   * email — off one array of values, exactly as `approve` does for the
   * welcome. It used to write the status and say nothing: the interview's Deny
   * sent the rejection, but a record rejected under Review went quiet.
   *
   * The reason is required because the message prints it — the funnel refuses
   * a blank value rather than bill for "Reason: ".
   *
   * The slot is this decision's own stamp, not the host record: a rejected host
   * re-applies on the SAME record, so a later rejection is a second message and
   * not a duplicate of the first.
   */
  async reject(id: string, notes: string) {
    const reason = notes?.trim() ?? '';
    if (!reason) {
      throw new GraphQLError('Add the reason before rejecting', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const h = await HostModel.findById(id);
    if (!h) throw new GraphQLError('Host not found', { extensions: { code: 'NOT_FOUND' } });
    // Re-rejecting is how an admin edits the note, so it stays allowed — the
    // message only goes out on the transition.
    const wasRejected = h.status === 'REJECTED';
    const decidedAt = new Date();
    h.status = 'REJECTED';
    h.rejected_at = decidedAt;
    h.reviewer_notes = reason;
    await h.save();
    if (!wasRejected) {
      await notifyLater({
        event: 'HOST_ONBOARDING_REJECTED',
        entityId: `${String(h._id)}:${decidedAt.getTime()}`,
        user: await waRecipient(h.user_id),
        name: h.full_name,
        params: [h.full_name, reason],
        email: h.email,
      });
    }
    return toPub(h);
  },
  async adminCreate(opts: {
    targetUserId: string;
    step1: any;
    step2: any;
    step3: any;
    submit?: boolean;
  }) {
    const h = await newHostFor(opts.targetUserId);
    const { dob, ...step1 } = opts.step1 ?? {};
    Object.assign(h, step1);
    h.dob = parseHostDob(dob);
    assignStep2(h, opts.step2);
    Object.assign(h, opts.step3);
    // A new host has no stored bank to compare with (the assign above already copied the input).
    if (opts.step3.bank_account !== undefined) h.bank_account = validatedBankAccountInput(opts.step3.bank_account) as any;
    if (opts.step3.tags !== undefined) h.tags = opts.step3.tags;
    h.step_completed = opts.submit ? 4 : 3;
    if (opts.submit) {
      h.status = 'SUBMITTED';
      h.submitted_at = new Date();
    }
    try {
      await h.save();
    } catch (err) {
      throw isDuplicateKeyError(err) ? alreadyHosts() : err;
    }
    return toPub(h);
  },
  /**
   * Replace ONLY a host's operating categories.
   *
   * `adminUpdate` can do this too, but it demands the full step1/2/3 payload —
   * so a caller who just wants to set categories has to round-trip every other
   * host field and risks clobbering anything its query did not select. The
   * admin's Roles dialog needs exactly this and nothing else.
   */
  async adminSetCategories(id: string, categories: any[]) {
    const h = await HostModel.findById(id);
    if (!h) throw new GraphQLError('Host not found', { extensions: { code: 'NOT_FOUND' } });
    h.host_categories = (await normalizeHostCategories(categories, h.host_categories ?? [])) as any;
    await h.save();
    return toPub(h);
  },
  async adminUpdate(id: string, opts: { step1: any; step2: any; step3: any; status?: string; categories?: any[] }) {
    const h = await HostModel.findById(id);
    if (!h) throw new GraphQLError('Host not found', { extensions: { code: 'NOT_FOUND' } });
    h.full_name = opts.step1.full_name;
    h.email = opts.step1.email;
    h.phone = opts.step1.phone;
    h.dob = parseHostDob(opts.step1.dob);
    assignStep2(h, opts.step2);
    h.police_verification_url = opts.step3.police_verification_url;
    if (opts.step3.police_verification_required !== undefined) h.police_verification_required = opts.step3.police_verification_required;
    h.full_address = opts.step3.full_address;
    if (opts.step3.bank_account !== undefined) h.bank_account = validatedBankAccountInput(opts.step3.bank_account, h.bank_account) as any;
    if (opts.step3.tags !== undefined) h.tags = opts.step3.tags;
    if (opts.categories !== undefined) {
      h.host_categories = (await normalizeHostCategories(opts.categories, h.host_categories ?? [])) as any;
    }
    h.step_completed = Math.max(h.step_completed ?? 0, 3);
    if (opts.status) {
      h.status = opts.status as any;
      if (opts.status === 'APPROVED' && !h.approved_at) h.approved_at = new Date();
      if (opts.status === 'SUBMITTED' && !h.submitted_at) h.submitted_at = new Date();
      if (opts.status !== 'REJECTED') h.rejected_at = null;
    }
    await h.save();
    if (opts.status === 'APPROVED') await assignApprovedHostRole(h.user_id);
    return toPub(h);
  },

  /** Admin-set cap on the host's monthly Pod Requests to venues; null falls back to the default of 10. */
  async setVenueRequestLimitOverride(hostId: string, limit: number | null) {
    if (limit !== null && (!Number.isInteger(limit) || limit < 0 || limit > 1000)) {
      throw new GraphQLError('The limit must be a whole number from 0 to 1000', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const h = await HostModel.findByIdAndUpdate(hostId, { $set: { venue_requests_limit_override: limit } }, { new: true });
    if (!h) throw new GraphQLError('Host not found', { extensions: { code: 'NOT_FOUND' } });
    return toPub(h);
  },

  /** Admin-set Minimum Advance Days for this host's new pods; null falls back to the platform's Pod Settings value. */
  async setPodMinAdvanceDaysOverride(hostId: string, days: number | null) {
    const { min, max } = POD_MIN_ADVANCE_DAYS_RANGE;
    if (days !== null && (!Number.isInteger(days) || days < min || days > max)) {
      throw new GraphQLError(`Minimum advance days must be a whole number from ${min} to ${max}`, {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    const h = await HostModel.findByIdAndUpdate(hostId, { $set: { pod_min_advance_days_override: days } }, { new: true });
    if (!h) throw new GraphQLError('Host not found', { extensions: { code: 'NOT_FOUND' } });
    return toPub(h);
  },

  async setActive(hostId: string, active: boolean) {
    const h = await HostModel.findById(hostId);
    if (!h) throw new GraphQLError('Host not found', { extensions: { code: 'NOT_FOUND' } });
    // Nothing changed, so nobody is told: an account message carries no entity
    // for the WhatsApp duplicate index to key on, and pressing Deactivate twice
    // would otherwise be two billed messages and two emails.
    if (h.is_active === active) return toPub(h);
    h.is_active = active;
    await h.save();

    // Notify the host via the dynamic /email-templates system.
    // The template slug is conventional; admin can edit copy from the admin UI.
    // Sent whether or not there is an address: sendEmail records a FAILED row
    // for an empty recipient, so a status change nobody was told about is
    // visible in Emails > Logs instead of leaving no trace at all.
    const slug = active ? 'host-activated' : 'host-deactivated';
    try {
      await sendEmail({
        to: h.email ?? '',
        subject: active ? 'Your host account is now active' : 'Your host account has been deactivated',
        template: slug,
        category: 'transactional',
        vars: {
          host_name: h.full_name ?? '',
          host_email: h.email ?? '',
          status: active ? 'active' : 'deactivated',
        },
      });
    } catch (err) {
      // Email failures should not block the status change.
      logs.server.warn('host.service', 'setActive', {
        error: err,
        slug,
        host_email: h.email,
        msg: `email failed for ${slug}`,
      });
    }

    await whatsappService.send({
      event: active ? 'HOST_ACCOUNT_REACTIVATED' : 'HOST_ACCOUNT_SUSPENDED',
      entityId: transitionEntityId(h.id),
      user: await waRecipient(h.user_id),
      name: h.full_name,
      params: [h.full_name],
    });

    return toPub(h);
  },

  /** Developer hard-delete: permanently removes a host record everywhere and
   * revokes their HOST role (host↔user is 1:1). BLOCKS when the host still has
   * live (non-deleted) pods so no active pod is orphaned. */
  async deleteHost(hostId: string) {
    if (!Types.ObjectId.isValid(hostId)) fail('BAD_USER_INPUT', 'Invalid host id');
    const host = await HostModel.findById(hostId);
    if (!host) fail('NOT_FOUND', 'Host not found');

    const podCount = await PodModel.countDocuments({ pod_hosts_id: host!.user_id, deleted_at: null });
    if (podCount > 0) {
      fail('BAD_REQUEST', `This host still hosts ${podCount} pod(s). Remove or reassign them before deleting.`);
    }

    await HostModel.deleteOne({ _id: host!._id });
    await removeUserRole(String(host!.user_id), 'HOST');
    return true;
  },

  /** Un-approve a user's host when their HOST role is revoked from Access. */
  async revokeApprovalForUser(userId: string) {
    const h = await HostModel.findOne({ user_id: new Types.ObjectId(userId) });
    if (h?.status === 'APPROVED') {
      h.status = 'REJECTED';
      h.rejected_at = new Date();
      h.reviewer_notes = 'Approval revoked — host access was removed.';
      await h.save();
    }
    return true;
  },

  /**
   * The grant half of `revokeApprovalForUser`: a Super Admin handing out HOST
   * from Portal Access is the approval. Without this the person held the role
   * (so the app showed them host tools) but had no host record — missing from
   * Onboarded Hosts, and with nowhere to keep host_categories, so Create-a-Pod
   * said "Assigned after host onboarding". Creates the record from the account
   * when there is none, re-approves one that is not approved, and leaves an
   * approved host alone. No welcome here: notifyPartnerAccessGranted sends it.
   */
  async ensureApprovedForUser(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return;
    const h = await getOrCreate(userId);
    if (h.status === 'APPROVED') return;
    if (!h.full_name || !h.email || !h.phone) {
      const u = await UserModel.findById(userId)
        .select('profile.first_name profile.last_name auth.email auth.phone')
        .lean<GrantedHostAccount>();
      const name = [u?.profile?.first_name, u?.profile?.last_name].filter(Boolean).join(' ').trim();
      if (!h.full_name && name) h.full_name = name;
      if (!h.email && u?.auth?.email) h.email = u.auth.email;
      if (!h.phone) h.phone = u ? userContactNumber(u) ?? '' : '';
    }
    h.status = 'APPROVED';
    h.approved_at = new Date();
    h.reviewer_notes = 'Approved — host access was granted.';
    await h.save();
  },

  /** Draft a host shell from an approved onboarding-meeting request so it shows
   * in the Onboarded Hosts list (status DRAFT). Idempotent per user.
   *
   * The meeting survey's Super → Category → Sub is seeded onto the host HERE —
   * this used to be dropped on the floor (the parameter simply had no
   * `category`), so every host onboarded through the meeting flow ended up with
   * an empty host_categories and Create-a-Pod showed "Assigned after host
   * onboarding" instead of their category. The venue twin
   * (venueService.createDraftFromApproval) always seeded its category; the host
   * side now does the same. */
  async createDraftFromApproval(prefill: {
    userId: string;
    name?: string;
    email?: string;
    phone?: string;
    category?: {
      super_category_id: string;
      category_id: string;
      sub_category_id: string;
    } | null;
    request_no?: string | null;
  }) {
    const h = await getOrCreate(prefill.userId);
    // An already-APPROVED host re-approved for a new meeting cycle still gets
    // the NEW category appended (same semantics as addCategoryFromRequest), so
    // the seed runs before the early return.
    if (prefill.category) {
      // Same identity rule as addCategoryFromRequest — one key, so the two
      // approval routes cannot disagree about what "already held" means.
      const key = hostCategoryKey(prefill.category);
      if (!(h.host_categories ?? []).some((c) => hostCategoryKey(c) === key)) {
        try {
          const normalized = await normalizeHostCategoryInput(prefill.category);
          h.host_categories.push({ ...normalized, request_no: prefill.request_no ?? '' });
        } catch {
          // Invalid or partial meeting triple — never block the draft (the
          // venue twin swallows the same way).
        }
      }
    }
    if (h.status === 'APPROVED') {
      await h.save();
      return toPub(h);
    }
    if (prefill.name && !h.full_name) h.full_name = prefill.name;
    if (prefill.email && !h.email) h.email = prefill.email;
    // Meeting phones arrive as "+91 9876543210" — the embedded space fails the
    // Edit dialog's own phone rule. Strip whitespace only, never digits, so a
    // foreign number is not truncated.
    if (prefill.phone && !h.phone) h.phone = prefill.phone.replace(/\s+/g, '');
    h.status = 'DRAFT';
    await h.save();
    return toPub(h);
  },

  /** Phone, DOB and a one-line address off the host's user account. Backs
   * `Host.account_profile`. Empty strings rather than null for what the user
   * never filled, so the Edit dialog treats every "blank" the same way. */
  async accountProfileForUser(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return null;
    const u = await UserModel.findById(userId)
      .select('auth.phone profile.dob profile.address')
      .lean<AccountProfileSource>();
    if (!u) return null;
    const phone = userContactNumber(u) ?? '';
    const a: AddressParts = u.profile?.address ?? {};
    const full_address = [a.line1, a.line2, a.landmark, a.city, a.state, a.pincode]
      .map((part) => (part == null ? '' : String(part).trim()))
      .filter(Boolean)
      .join(', ');
    return {
      phone,
      dob: u.profile?.dob ? new Date(u.profile.dob).toISOString() : null,
      full_address,
    };
  },

  /** The Super → Category → Sub the applicant picked in the Earn with Duncit
   * gate, read back from their latest HOST onboarding meeting that carries a
   * complete triple. Backs `Host.survey_category`: the Review dialog shows it
   * as what they applied with, and prefills it when host_categories is empty.
   * Null when they never booked a meeting, never completed the cascade, or the
   * taxonomy moved under them since (a stale triple is not offered). */
  async surveyCategoryForUser(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return null;
    const meeting = await MeetingModel.findOne({
      user_id: new Types.ObjectId(userId),
      kind: 'HOST',
      super_category_id: { $ne: null },
      category_id: { $ne: null },
      sub_category_id: { $ne: null },
    }).sort({ created_at: -1 });
    if (!meeting) return null;
    try {
      const c = await normalizeHostCategoryInput({
        super_category_id: String(meeting.super_category_id),
        category_id: String(meeting.category_id),
        sub_category_id: String(meeting.sub_category_id),
      });
      return {
        super_category_id: String(c.super_category_id),
        category_id: String(c.category_id),
        sub_category_id: String(c.sub_category_id),
        super_category_name: c.super_category_name,
        category_name: c.category_name,
        sub_category_name: c.sub_category_name,
        request_no: meeting.request_no ?? '',
      };
    } catch {
      return null;
    }
  },

  /**
   * Append a category mapping to an approved host from an approved Host Request.
   *
   * Idempotent on BOTH the request and the category itself. Keying on
   * `request_no` alone was the bug: a host onboarded for Sports › Badminton
   * through an approval meeting, who is then approved for that same category
   * through a Host Request, arrives here with a request_no nothing matches —
   * and gets a second, identical entry. A host holds a category once, however
   * many routes said so.
   */
  async addCategoryFromRequest(hostUserId: string, mapping: IHostCategory) {
    const h = await HostModel.findOne({ user_id: new Types.ObjectId(hostUserId) });
    if (!h) throw new GraphQLError('Host not found', { extensions: { code: 'NOT_FOUND' } });
    const key = hostCategoryKey(mapping);
    const exists = (h.host_categories ?? []).some(
      (c) => c.request_no === mapping.request_no || hostCategoryKey(c) === key,
    );
    if (!exists) {
      h.host_categories.push({
        super_category_id: mapping.super_category_id ?? null,
        category_id: mapping.category_id ?? null,
        sub_category_id: mapping.sub_category_id ?? null,
        super_category_name: mapping.super_category_name ?? '',
        category_name: mapping.category_name ?? '',
        sub_category_name: mapping.sub_category_name ?? '',
        request_no: mapping.request_no ?? '',
      });
      await h.save();
    }
    return toPub(h);
  },
};
