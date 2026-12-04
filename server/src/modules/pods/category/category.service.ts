import { GraphQLError } from 'graphql';
import {
  CategoryModel,
  CATEGORY_ICON_POSITIONS,
  DEFAULT_CATEGORY_ICON_SIZE,
  MAX_CO_HOSTS,
  MIN_CO_HOSTS,
  MIN_PAX_CEILING,
  MIN_PAX_FLOOR,
  type CategoryIconPosition,
  type CategoryLevel,
  type ICategoryIconLayout,
} from './category.model';

interface IconLayoutInput {
  position?: CategoryIconPosition | null;
  width?: number | null;
  height?: number | null;
}

const ICON_POSITION_SET = new Set<CategoryIconPosition>(CATEGORY_ICON_POSITIONS);
const MAX_ICON_SIZE = 200;

/**
 * A line icon is an image URL the apps fetch and tint: https only (or blank to
 * clear it), so a typo or a script never reaches a member's screen.
 */
export const normalizeLineIconUrl = (value?: string | null): string => {
  const url = (value ?? '').trim();
  if (!url) return '';
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:') {
    throw new GraphQLError('Line icon must be an https:// image URL', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return url;
};

/** Normalises an icon-layout input into a stored layout (position defaults to
 * TOP; width/height are clamped to 1–200). Returns undefined to clear it. */
const toIconLayout = (input?: IconLayoutInput | null): ICategoryIconLayout | undefined => {
  if (!input) return undefined;
  const position = ICON_POSITION_SET.has(input.position as CategoryIconPosition)
    ? (input.position as CategoryIconPosition)
    : 'TOP';
  const clamp = (value: number | null | undefined) =>
    Math.min(MAX_ICON_SIZE, Math.max(1, Math.round(Number(value) || DEFAULT_CATEGORY_ICON_SIZE)));
  return { position, width: clamp(input.width), height: clamp(input.height) };
};

/** doc sub-document → GraphQL CategoryIconLayout (null when unset). */
const layoutToPub = (layout?: ICategoryIconLayout | null) =>
  layout
    ? {
        position: layout.position ?? 'TOP',
        width: layout.width ?? DEFAULT_CATEGORY_ICON_SIZE,
        height: layout.height ?? DEFAULT_CATEGORY_ICON_SIZE,
      }
    : null;
import { ClubModel } from '@modules/clubs/club/club.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { escapedSearchRegex } from '@utils/table-query';
import { FaqModel } from '@modules/support/faq/faq.model';
import { FaqSubmissionModel } from '@modules/support/faq/faqSubmission.model';
import { ActiveUserPingModel } from '@modules/platform/analytics/activeUser.model';

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const toPub = (d: any) => {
  if (!d) return null;
  return {
    id: String(d._id),
    name: d.name,
    slug: d.slug,
    icon: d.icon ?? '',
    icon_dark: d.icon_dark ?? '',
    line_icon_url: d.line_icon_url ?? '',
    description: d.description ?? '',
    media: (d.media ?? []).map((m: any) => ({ url: m.url, type: m.type ?? 'IMAGE' })),
    level: d.level,
    parent_id: d.parent_id ? String(d.parent_id) : null,
    is_active: !!d.is_active,
    is_system: !!d.is_system,
    sort_order: d.sort_order ?? 0,
    allow_co_hosts: !!d.allow_co_hosts,
    max_co_hosts: d.max_co_hosts ?? MIN_CO_HOSTS,
    min_pax: d.min_pax ?? MIN_PAX_FLOOR,
    icon_layout_mweb: layoutToPub(d.icon_layout_mweb),
    icon_layout_native: layoutToPub(d.icon_layout_native),
    gift_card_image_front: d.gift_card_image_front ?? '',
    gift_card_image_back: d.gift_card_image_back ?? '',
    created_at: d.created_at?.toISOString?.() ?? '',
    updated_at: d.updated_at?.toISOString?.() ?? '',
  };
};

function notFound(): never {
  throw new GraphQLError('Category not found', { extensions: { code: 'NOT_FOUND' } });
}

/**
 * Co-hosting is configured on the SUB level only, and the cap is bounded.
 * Rejecting (rather than silently clamping) keeps the admin honest about what
 * they saved.
 */
function validateCoHosts(
  level: CategoryLevel,
  input: { allow_co_hosts?: boolean; max_co_hosts?: number }
) {
  const touchesCoHosts = input.allow_co_hosts !== undefined || input.max_co_hosts !== undefined;
  if (touchesCoHosts && level !== 'SUB') {
    throw new GraphQLError('Co-hosting can only be configured on a sub-category', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (
    input.max_co_hosts !== undefined &&
    (!Number.isInteger(input.max_co_hosts) ||
      input.max_co_hosts < MIN_CO_HOSTS ||
      input.max_co_hosts > MAX_CO_HOSTS)
  ) {
    throw new GraphQLError(`max_co_hosts must be between ${MIN_CO_HOSTS} and ${MAX_CO_HOSTS}`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

/**
 * The minimum pax an activity needs is a SUB-level concern — it describes the
 * game, not the tier above it. Bounded like max_co_hosts, and rejected rather
 * than clamped so the admin knows exactly what was saved.
 */
function validateMinPax(level: CategoryLevel, input: { min_pax?: number }) {
  if (input.min_pax === undefined) return;
  if (level !== 'SUB') {
    throw new GraphQLError('Minimum pax can only be configured on a sub-category', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (
    !Number.isInteger(input.min_pax) ||
    input.min_pax < MIN_PAX_FLOOR ||
    input.min_pax > MIN_PAX_CEILING
  ) {
    throw new GraphQLError(`min_pax must be between ${MIN_PAX_FLOOR} and ${MIN_PAX_CEILING}`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

/**
 * Icon layout is a CATEGORY-level concern only (it drives the vibe tabber, whose
 * first row is the CATEGORY tier). Rejecting on SUPER/SUB keeps the data honest.
 */
function validateIconLayout(
  level: CategoryLevel,
  input: { icon_layout_mweb?: unknown; icon_layout_native?: unknown }
) {
  const touches = input.icon_layout_mweb !== undefined || input.icon_layout_native !== undefined;
  if (touches && level !== 'CATEGORY') {
    throw new GraphQLError('Icon layout can only be configured on a category', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

function validateParent(level: CategoryLevel, parent: any) {
  if (level === 'SUPER') {
    if (parent) {
      throw new GraphQLError('Super category must not have a parent', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    return;
  }
  if (!parent) {
    throw new GraphQLError(`${level} requires a parent_id`, {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (level === 'CATEGORY' && parent.level !== 'SUPER') {
    throw new GraphQLError('Category parent must be a SUPER category', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (level === 'SUB' && parent.level !== 'CATEGORY') {
    throw new GraphQLError('Sub-category parent must be a CATEGORY', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
}

export const categoryService = {
  async list(filter?: { level?: CategoryLevel; parent_id?: string | null; search?: string }) {
    const q: any = {};
    if (filter?.level) q.level = filter.level;
    if (filter?.parent_id !== undefined) q.parent_id = filter.parent_id || null;
    // ESCAPED: the raw string used to be compiled as a pattern, so a search of
    // ".*" listed every category and a crafted one could pin the event loop.
    if (filter?.search) q.name = escapedSearchRegex(filter.search);
    const docs = await CategoryModel.find(q).sort({ sort_order: 1, name: 1 });
    return docs.map(toPub);
  },

  async tree() {
    const all = await CategoryModel.find().sort({ sort_order: 1, name: 1 });
    return all.map(toPub);
  },

  async getById(id: string) {
    const d = await CategoryModel.findById(id);
    return toPub(d);
  },

  async create(input: {
    name: string;
    level: CategoryLevel;
    parent_id?: string | null;
    icon?: string;
    icon_dark?: string;
    line_icon_url?: string;
    description?: string;
    media?: { url: string; type?: 'IMAGE' | 'VIDEO' }[];
    sort_order?: number;
    allow_co_hosts?: boolean;
    max_co_hosts?: number;
    min_pax?: number;
    icon_layout_mweb?: IconLayoutInput | null;
    icon_layout_native?: IconLayoutInput | null;
    gift_card_image_front?: string | null;
    gift_card_image_back?: string | null;
  }) {
    const parent = input.parent_id ? await CategoryModel.findById(input.parent_id) : null;
    if (input.parent_id && !parent) notFound();
    validateParent(input.level, parent);
    validateCoHosts(input.level, input);
    validateMinPax(input.level, input);
    validateIconLayout(input.level, input);

    const slug = slugify(input.name);
    const dupe = await CategoryModel.findOne({ parent_id: input.parent_id ?? null, slug });
    if (dupe) {
      throw new GraphQLError('A sibling with that name already exists', {
        extensions: { code: 'CONFLICT' },
      });
    }

    const doc = await CategoryModel.create({
      name: input.name.trim(),
      slug,
      level: input.level,
      parent_id: input.parent_id ?? null,
      icon: input.icon ?? '',
      icon_dark: (input.icon_dark ?? '').trim(),
      line_icon_url: normalizeLineIconUrl(input.line_icon_url),
      description: input.description ?? '',
      media: input.media ?? [],
      sort_order: input.sort_order ?? 0,
      allow_co_hosts: input.allow_co_hosts ?? false,
      max_co_hosts: input.max_co_hosts ?? MIN_CO_HOSTS,
      min_pax: input.min_pax ?? MIN_PAX_FLOOR,
      icon_layout_mweb: toIconLayout(input.icon_layout_mweb),
      icon_layout_native: toIconLayout(input.icon_layout_native),
      gift_card_image_front: (input.gift_card_image_front ?? '').trim(),
      gift_card_image_back: (input.gift_card_image_back ?? '').trim(),
    });
    return toPub(doc);
  },

  async update(
    id: string,
    input: {
      name?: string;
      icon?: string;
      icon_dark?: string;
      line_icon_url?: string;
      description?: string;
      media?: { url: string; type?: 'IMAGE' | 'VIDEO' }[];
      sort_order?: number;
      is_active?: boolean;
      allow_co_hosts?: boolean;
      max_co_hosts?: number;
      min_pax?: number;
      icon_layout_mweb?: IconLayoutInput | null;
      icon_layout_native?: IconLayoutInput | null;
      gift_card_image_front?: string | null;
      gift_card_image_back?: string | null;
    }
  ) {
    const doc = await CategoryModel.findById(id);
    if (!doc) notFound();
    validateCoHosts(doc.level, input);
    validateMinPax(doc.level, input);
    validateIconLayout(doc.level, input);
    if (input.name !== undefined) {
      doc.name = input.name.trim();
      doc.slug = slugify(input.name);
    }
    if (input.icon !== undefined) doc.icon = input.icon;
    if (input.icon_dark !== undefined) doc.icon_dark = input.icon_dark.trim();
    if (input.line_icon_url !== undefined) doc.line_icon_url = normalizeLineIconUrl(input.line_icon_url);
    if (input.description !== undefined) doc.description = input.description;
    if (input.media !== undefined) doc.media = input.media as any;
    if (input.sort_order !== undefined) doc.sort_order = input.sort_order;
    if (input.is_active !== undefined) doc.is_active = input.is_active;
    if (input.allow_co_hosts !== undefined) doc.allow_co_hosts = input.allow_co_hosts;
    if (input.max_co_hosts !== undefined) doc.max_co_hosts = input.max_co_hosts;
    if (input.min_pax !== undefined) doc.min_pax = input.min_pax;
    if (input.icon_layout_mweb !== undefined) {
      doc.icon_layout_mweb = toIconLayout(input.icon_layout_mweb);
    }
    if (input.icon_layout_native !== undefined) {
      doc.icon_layout_native = toIconLayout(input.icon_layout_native);
    }
    if (input.gift_card_image_front !== undefined) {
      doc.gift_card_image_front = (input.gift_card_image_front ?? '').trim();
    }
    if (input.gift_card_image_back !== undefined) {
      doc.gift_card_image_back = (input.gift_card_image_back ?? '').trim();
    }
    await doc.save();
    return toPub(doc);
  },

  async remove(id: string) {
    const doc = await CategoryModel.findById(id);
    if (!doc) notFound();

    // Cascade-delete is fully dynamic — no system/seed protection. Deleting a
    // SUPER category removes all of its descendant CATEGORY/SUB rows along
    // with the related business data (clubs, pods, sliders, FAQs, FAQ
    // submissions, and analytics pings) so the admin doesn't get blocked by
    // legacy references.
    const rootId = doc!._id;
    const isSuper = doc!.level === 'SUPER';

    // Collect every descendant category id (CATEGORY children of a SUPER, plus
    // SUB children of those CATEGORYs). For non-SUPER deletes we still cascade
    // through any direct children to keep the tree consistent.
    const childCats = await CategoryModel.find({ parent_id: rootId });
    const childCatIds = childCats.map((c) => c._id);
    const grandChildCats = childCatIds.length
      ? await CategoryModel.find({ parent_id: { $in: childCatIds } })
      : [];
    const grandChildCatIds = grandChildCats.map((c) => c._id);
    const allCategoryIds = [rootId, ...childCatIds, ...grandChildCatIds];

    // 1. Find clubs that belong to this branch (by super_category_id when
    //    deleting a SUPER, otherwise by category_id match) so we can also
    //    remove their pods.
    const clubMatch: any = isSuper
      ? { $or: [{ super_category_id: rootId }, { category_id: { $in: allCategoryIds } }] }
      : { category_id: { $in: allCategoryIds } };
    const clubs = await ClubModel.find(clubMatch).select('_id');
    const clubIds = clubs.map((c) => c._id);

    // 2. Delete pods first (depend on clubs).
    if (clubIds.length) {
      await PodModel.deleteMany({ club_id: { $in: clubIds } });
      await ClubModel.deleteMany({ _id: { $in: clubIds } });
    }

    // 3. FAQs reference super_category_id directly.
    if (isSuper) {
      await FaqModel.deleteMany({ super_category_id: rootId });
    }

    // 4. Slug-based references (FAQ submissions, active-user pings).
    const slug = doc!.slug;
    if (slug) {
      await FaqSubmissionModel.deleteMany({ super_category_slug: slug });
      await ActiveUserPingModel.deleteMany({ super_category_slug: slug });
    }

    // 5. Finally remove descendant categories then the row itself.
    if (grandChildCatIds.length) {
      await CategoryModel.deleteMany({ _id: { $in: grandChildCatIds } });
    }
    if (childCatIds.length) {
      await CategoryModel.deleteMany({ _id: { $in: childCatIds } });
    }
    await doc!.deleteOne();
    return true;
  },

  async seedDefaults() {
    // Super categories are managed entirely through the admin UI.
    // No automatic seeding — nothing to do here.
  },
};
