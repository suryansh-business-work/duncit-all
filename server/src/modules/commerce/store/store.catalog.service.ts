import { Types, type PipelineStage } from 'mongoose';
import { ProductReviewModel, SHOWN_REVIEWS } from '@modules/venues/productReview/productReview.model';
import { productReviewService } from '@modules/venues/productReview/productReview.service';
import { StoreBrandModel, StoreCategoryModel, StoreFacetModel, StorePetTypeModel } from './storeTaxonomy.model';
import { StoreCollectionModel, StoreHomeSectionModel, type IStoreCollection } from './storeMerch.model';
import { getStoreSettings } from './storeSettings.model';
import { StoreProductModel } from './storeProduct.model';
import {
  listingOf,
  toStoreCard,
  toStoreVariant,
  totalAvailable,
  unitPriceOf,
  variantOptionsOf,
  type RatingSummary,
} from './store.product';
import { pricedUnitExpr } from './store.priceHistory';
import { round2, searchRegex, toObjectId, toObjectIds } from './store.shared';

/**
 * The storefront's reads of the catalogue: the shelf search (filters, sort,
 * facet counts), a product page, and the lists a page hangs off it. Public — a
 * shopper browses without signing in — so nothing here returns anything the
 * product's own public fields do not already say.
 */

/** Published: the only products a shopper may ever see. */
export function listedFilter(extra: Record<string, unknown> = {}) {
  return { status: 'PUBLISHED', ...extra };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Average stars and review count for a batch of products, in one read. */
export async function ratingsFor(ids: readonly unknown[]): Promise<Map<string, RatingSummary>> {
  const objectIds = toObjectIds(ids);
  if (objectIds.length === 0) return new Map();
  const rows = await ProductReviewModel.aggregate<{ _id: Types.ObjectId; average: number; count: number }>([
    { $match: { product_id: { $in: objectIds }, ...SHOWN_REVIEWS } },
    { $group: { _id: '$product_id', average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { average: round1(r.average), count: r.count }]));
}

/** A best seller is in the top fifth of the shelf by units sold, and has sold at least this many. */
const BESTSELLER_SHARE = 0.2;
const BESTSELLER_MIN_SOLD = 5;

/** The products that may be called a best seller, from units really sold — nobody can type it in. */
export async function bestsellerIds(): Promise<Set<string>> {
  const listed = await StoreProductModel.countDocuments(listedFilter());
  if (listed === 0) return new Set();
  const rows = await StoreProductModel.find(listedFilter({ 'store.sold_count': { $gte: BESTSELLER_MIN_SOLD } }))
    .sort({ 'store.sold_count': -1, _id: -1 })
    .limit(Math.ceil(listed * BESTSELLER_SHARE))
    .select('_id')
    .lean();
  return new Set(rows.map((r) => String(r._id)));
}

/** Cards for a list of product docs, ratings included. */
export async function cardsFor(docs: any[]) {
  const [ratings, best] = await Promise.all([ratingsFor(docs.map((d) => d._id)), bestsellerIds()]);
  return docs.map((d) => toStoreCard(d, ratings.get(String(d._id)), best.has(String(d._id))));
}

/** A category and every category beneath it — a shelf for "Food" shows Dry Food too. */
async function categoryWithDescendants(rootId: Types.ObjectId): Promise<Types.ObjectId[]> {
  const all = await StoreCategoryModel.find({ is_active: true }).select('_id parent_id').lean();
  const children = new Map<string, Types.ObjectId[]>();
  for (const c of all) {
    const parent = c.parent_id ? String(c.parent_id) : '';
    children.set(parent, [...(children.get(parent) ?? []), c._id as Types.ObjectId]);
  }
  const out: Types.ObjectId[] = [];
  const queue = [rootId];
  while (queue.length) {
    const id = queue.shift()!;
    out.push(id);
    queue.push(...(children.get(String(id)) ?? []));
  }
  return out;
}

export type StoreSort =
  | 'RELEVANCE'
  | 'NEWEST'
  | 'PRICE_ASC'
  | 'PRICE_DESC'
  | 'BESTSELLING'
  | 'DISCOUNT'
  | 'RATING';

export interface StoreFacetFilter {
  facet: string;
  values: string[];
}

export interface StoreSearchInput {
  q?: string | null;
  pet_type?: string | null;
  category?: string | null;
  collection?: string | null;
  brand_ids?: string[] | null;
  facets?: StoreFacetFilter[] | null;
  min_price?: number | null;
  max_price?: number | null;
  in_stock_only?: boolean | null;
  on_sale?: boolean | null;
  /** At least this much below the lowest price of the last 30 days — a flash sale's "30% and more" tab. */
  min_discount_pct?: number | null;
  /** A FLASH_SALE section: only products whose sale price ends with it, and nothing once it has ended. */
  flash_sale?: string | null;
  sort?: StoreSort | null;
  page?: number | null;
  page_size?: number | null;
}

const SORTS: Record<StoreSort, Record<string, 1 | -1>> = {
  RELEVANCE: { _in_stock: -1, 'store.featured': -1, 'store.sort_rank': -1, 'store.sold_count': -1, _id: -1 },
  NEWEST: { 'store.listed_at': -1, _id: -1 },
  PRICE_ASC: { _price: 1, _id: 1 },
  PRICE_DESC: { _price: -1, _id: -1 },
  BESTSELLING: { 'store.sold_count': -1, _id: -1 },
  DISCOUNT: { _discount: -1, _id: -1 },
  RATING: { _rating: -1, _rating_count: -1, _id: -1 },
};

/** The unit a card leads with, as `leadVariant` picks it: the cheapest in stock, else the cheapest. */
const LEAD_UNIT = {
  $let: {
    vars: { pool: { $filter: { input: '$_units', as: 'u', cond: { $gt: ['$$u.stock', 0] } } } },
    in: {
      $reduce: {
        input: { $cond: [{ $gt: [{ $size: '$$pool' }, 0] }, '$$pool', '$_units'] },
        initialValue: null,
        in: {
          $cond: [
            { $or: [{ $eq: ['$$value', null] }, { $lt: ['$$this.price', '$$value.price'] }] },
            '$$this',
            '$$value',
          ],
        },
      },
    },
  },
};

/** The derived columns every shelf sorts and filters on — price now, stock, honest discount. */
const derivedStages = (now: Date): PipelineStage[] => [
  { $addFields: { _variant_count: { $size: { $ifNull: ['$variants', []] } } } },
  {
    $addFields: {
      _units: {
        $cond: [
          { $gt: ['$_variant_count', 0] },
          { $map: { input: '$variants', as: 'u', in: pricedUnitExpr('$$u', now) } },
          [pricedUnitExpr('$$ROOT', now)],
        ],
      },
      _available: { $max: [0, '$inventory_count'] },
      _variant_stock: { $sum: '$variants.inventory_count' },
    },
  },
  {
    $addFields: {
      _price: { $min: '$_units.price' },
      _lead: LEAD_UNIT,
      _in_stock: {
        $and: [
          { $gt: ['$_available', 0] },
          { $or: [{ $eq: ['$_variant_count', 0] }, { $gt: ['$_variant_stock', 0] }] },
        ],
      },
    },
  },
  { $addFields: { _discount: '$_lead.off', _on_sale: '$_lead.on_sale' } },
];

/** Stars joined on, only for the one sort that needs them. */
const RATING_STAGES = (): PipelineStage[] => [
  {
    $lookup: {
      from: ProductReviewModel.collection.name,
      let: { pid: '$_id' },
      pipeline: [
        { $match: { ...SHOWN_REVIEWS, $expr: { $eq: ['$product_id', '$$pid'] } } },
        { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
      ],
      as: '_reviews',
    },
  },
  {
    $addFields: {
      _rating: { $ifNull: [{ $first: '$_reviews.avg' }, 0] },
      _rating_count: { $ifNull: [{ $first: '$_reviews.count' }, 0] },
    },
  },
];

/** The heavy text a shelf never renders. */
const SHELF_PROJECTION = {
  description: 0,
  'store.feeding_guide': 0,
  'store.care_instructions': 0,
  'store.ingredients': 0,
  'store.specifications': 0,
  _reviews: 0,
  _units: 0,
  _lead: 0,
  'price_trail.log': 0,
  'variants.price_trail.log': 0,
};

/** Resolve a collection into the product filter + post-filter it stands for. */
async function collectionFilters(collection: IStoreCollection) {
  if (collection.mode === 'MANUAL') {
    return { match: { _id: { $in: collection.product_ids } }, post: {} as Record<string, unknown> };
  }
  const rules = collection.rules;
  const match: Record<string, unknown> = {};
  if (rules.pet_type_ids?.length) match['store.pet_type_ids'] = { $in: rules.pet_type_ids };
  if (rules.category_ids?.length) match['store.category_ids'] = { $in: rules.category_ids };
  if (rules.brand_ids?.length) match.brand_id = { $in: rules.brand_ids };
  if (rules.tags?.length) match['store.search_keywords'] = { $in: rules.tags };
  if (rules.featured_only) match['store.featured'] = true;
  const post: Record<string, unknown> = {};
  if (rules.min_discount_pct > 0) post._discount = { $gte: rules.min_discount_pct };
  if (rules.max_price > 0) post._price = { $lte: rules.max_price };
  if (rules.in_stock_only) post._in_stock = true;
  return { match, post };
}

/**
 * A flash sale's shelf: products whose own sale ends no later than the section
 * does, so its countdown never promises a deadline their price does not keep.
 * A section that is off, not begun or over matches nothing.
 */
async function flashSaleClause(sectionId: string, now: Date): Promise<Record<string, unknown>> {
  const section = await StoreHomeSectionModel.findOne({
    _id: toObjectId(sectionId),
    kind: 'FLASH_SALE',
    is_active: true,
    $and: [
      { $or: [{ starts_at: null }, { starts_at: { $lte: now } }] },
      { $or: [{ ends_at: null }, { ends_at: { $gt: now } }] },
    ],
  })
    .select('ends_at')
    .lean();
  if (!section) return { _id: null };
  return { sale_ends_at: { $gt: now, ...(section.ends_at ? { $lte: section.ends_at } : {}) } };
}

type Clause = Record<string, unknown>;

/** One chosen facet, kept apart so its own options can be counted without it. */
interface FacetClause {
  facet_id: Types.ObjectId | null;
  clause: Clause;
}

/** Products that carry every clause; none given matches all. */
const matching = (...clauses: Clause[]): PipelineStage.FacetPipelineStage[] => (clauses.length ? [{ $match: { $and: clauses } }] : []);

/** How many products carry each option of a facet (`only` one, or all but the chosen ones). */
const facetCounts = (only: Clause): PipelineStage.FacetPipelineStage[] => [
  { $unwind: '$store.facet_values' },
  { $match: only },
  { $unwind: '$store.facet_values.values' },
  { $group: { _id: { f: '$store.facet_values.facet_id', v: '$store.facet_values.values' }, count: { $sum: 1 } } },
];

const facetKey = (index: number) => `facet_${index}`;

/** Everything the shelf is narrowed to BEFORE the derived columns exist. */
async function preFilter(input: StoreSearchInput, now: Date) {
  const and: Record<string, unknown>[] = [];
  let post: Record<string, unknown> = {};
  const q = String(input.q ?? '').trim();
  if (q) {
    const r = searchRegex(q);
    and.push({
      $or: [
        { product_name: r },
        { 'store.title': r },
        { brand_name: r },
        { 'store.search_keywords': r },
        { short_description: r },
      ],
    });
  }
  if (input.category) {
    const category = await StoreCategoryModel.findOne({ slug: input.category, is_active: true }).select('_id');
    const ids = category ? await categoryWithDescendants(category._id as Types.ObjectId) : [];
    and.push({ 'store.category_ids': { $in: ids } });
  }
  if (input.collection) {
    const collection = await StoreCollectionModel.findOne({ slug: input.collection, is_active: true });
    if (collection) {
      const filters = await collectionFilters(collection);
      and.push(filters.match);
      post = { ...post, ...filters.post };
    } else {
      and.push({ _id: null });
    }
  }
  if (input.flash_sale) and.push(await flashSaleClause(input.flash_sale, now));
  const brands = toObjectIds(input.brand_ids);
  if (brands.length) and.push({ brand_id: { $in: brands } });
  return { match: listedFilter(and.length ? { $and: and } : {}), post };
}

/** The chosen pet's clause; a pet the store no longer has matches nothing. */
async function petClause(slug: string | null | undefined): Promise<Clause[]> {
  if (!slug) return [];
  const pet = await StorePetTypeModel.findOne({ slug, is_active: true }).select('_id');
  return [{ 'store.pet_type_ids': pet?._id ?? null }];
}

/** One `$elemMatch` per chosen facet: a product must carry one of the values. */
async function facetClauses(facets: StoreFacetFilter[] | null | undefined): Promise<FacetClause[]> {
  const chosen = (facets ?? []).filter((f) => f.facet && f.values?.length);
  if (chosen.length === 0) return [];
  const defs = await StoreFacetModel.find({ slug: { $in: chosen.map((f) => f.facet) } }).select('_id slug');
  const idBySlug = new Map(defs.map((d) => [d.slug, d._id]));
  return chosen.map((f) => {
    const facet_id = idBySlug.get(f.facet) ?? null;
    return { facet_id, clause: { 'store.facet_values': { $elemMatch: { facet_id, values: { $in: f.values } } } } };
  });
}

/** The price filter, on its own: the range on offer is counted without it. */
function priceClause(input: StoreSearchInput): Clause[] {
  const price: Record<string, number> = {};
  if (Number(input.min_price) > 0) price.$gte = Number(input.min_price);
  if (Number(input.max_price) > 0) price.$lte = Number(input.max_price);
  return Object.keys(price).length ? [{ _price: price }] : [];
}

/** The filters that need the derived columns. */
function postFilter(input: StoreSearchInput, collectionPost: Record<string, unknown>) {
  const post: Record<string, unknown> = { ...collectionPost };
  if (input.in_stock_only) post._in_stock = true;
  if (input.flash_sale) post._on_sale = true;
  const minDiscount = Math.min(95, Math.max(0, Number(input.min_discount_pct) || 0));
  if (minDiscount > 0) post._discount = { $gte: minDiscount };
  return post;
}

type FacetCount = { _id: { f: Types.ObjectId; v: string }; count: number };

interface SearchFacetRows {
  items: any[];
  total: { n: number }[];
  price: { min: number; max: number }[];
  brands: { _id: Types.ObjectId; name: string; count: number }[];
  facets: FacetCount[];
  pets: { _id: Types.ObjectId; count: number }[];
  on_sale: { n: number }[];
  /** `facet_0`, `facet_1`…: the options of each chosen facet. */
  [facet: string]: unknown[];
}

/** Turn the raw facet counts into the filter panel: every active facet, its options with counts. */
async function facetPanel(rows: FacetCount[], selected: StoreFacetFilter[]) {
  const counts = new Map(rows.map((r) => [`${String(r._id.f)}|${r._id.v}`, r.count]));
  const defs = await StoreFacetModel.find({ is_active: true }).sort({ sort_order: 1, name: 1 }).lean();
  const chosen = new Map(selected.map((s) => [s.facet, new Set(s.values)]));
  return defs
    .map((d) => ({
      id: String(d._id),
      name: d.name,
      slug: d.slug,
      options: d.options
        .map((o) => ({
          label: o.label,
          slug: o.slug,
          count: counts.get(`${String(d._id)}|${o.slug}`) ?? 0,
          selected: chosen.get(d.slug)?.has(o.slug) ?? false,
        }))
        .filter((o) => o.count > 0 || o.selected),
    }))
    .filter((d) => d.options.length > 0);
}

async function petPanel(rows: SearchFacetRows['pets'], selected: string | null | undefined) {
  const counts = new Map(rows.map((r) => [String(r._id), r.count]));
  const pets = await StorePetTypeModel.find({ is_active: true }).sort({ sort_order: 1, name: 1 }).lean();
  return pets
    .map((p) => ({
      id: String(p._id),
      name: p.name,
      slug: p.slug,
      count: counts.get(String(p._id)) ?? 0,
      selected: p.slug === selected,
    }))
    .filter((p) => p.count > 0 || p.selected);
}

export const storeCatalogService = {
  /**
   * One shelf: its products, and what each filter could still offer. A filter
   * is counted without itself, so picking Dogs still shows how many Cats there
   * are, and a price dragged down can be dragged up again.
   */
  async search(input: StoreSearchInput) {
    const page = Math.max(1, Math.floor(Number(input.page) || 1));
    const pageSize = Math.min(48, Math.max(1, Math.floor(Number(input.page_size) || 24)));
    const sortKey: StoreSort = input.sort && SORTS[input.sort] ? input.sort : 'RELEVANCE';
    const now = new Date();
    const { match, post } = await preFilter(input, now);
    const pipeline: PipelineStage[] = [{ $match: match }, ...derivedStages(now)];
    const after = postFilter(input, post);
    if (Object.keys(after).length) pipeline.push({ $match: after });
    if (sortKey === 'RATING') pipeline.push(...RATING_STAGES());
    const [pet, chosen] = await Promise.all([petClause(input.pet_type), facetClauses(input.facets)]);
    const price = priceClause(input);
    const sale: Clause[] = input.on_sale ? [{ _discount: { $gt: 0 } }] : [];
    const facets = chosen.map((f) => f.clause);
    const all = matching(...pet, ...facets, ...price, ...sale);
    pipeline.push({
      $facet: {
        items: [...all, { $sort: SORTS[sortKey] }, { $skip: (page - 1) * pageSize }, { $limit: pageSize }, { $project: SHELF_PROJECTION }],
        total: [...all, { $count: 'n' }],
        price: [...matching(...pet, ...facets, ...sale), { $group: { _id: null, min: { $min: '$_price' }, max: { $max: '$_price' } } }],
        brands: [
          ...all,
          { $match: { brand_id: { $ne: null } } },
          { $group: { _id: '$brand_id', name: { $first: '$brand_name' }, count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 40 },
        ],
        facets: [...all, ...facetCounts({ 'store.facet_values.facet_id': { $nin: chosen.map((f) => f.facet_id) } })],
        ...Object.fromEntries(
          chosen.map((f, index) => [
            facetKey(index),
            [...matching(...pet, ...facets.filter((clause) => clause !== f.clause), ...price, ...sale), ...facetCounts({ 'store.facet_values.facet_id': f.facet_id })],
          ])
        ),
        pets: [...matching(...facets, ...price, ...sale), { $unwind: '$store.pet_type_ids' }, { $group: { _id: '$store.pet_type_ids', count: { $sum: 1 } } }],
        on_sale: [...matching(...pet, ...facets, ...price, { _discount: { $gt: 0 } }), { $count: 'n' }],
      },
    });
    const [rows] = await StoreProductModel.aggregate<SearchFacetRows>(pipeline);
    const selectedBrands = new Set((input.brand_ids ?? []).map(String));
    return {
      items: await cardsFor(rows.items),
      total: rows.total[0]?.n ?? 0,
      page,
      page_size: pageSize,
      sort: sortKey,
      price_min: round2(rows.price[0]?.min ?? 0),
      price_max: round2(rows.price[0]?.max ?? 0),
      brands: rows.brands.map((b) => ({
        id: b._id.toHexString(),
        name: b.name,
        count: b.count,
        selected: selectedBrands.has(b._id.toHexString()),
      })),
      on_sale_count: rows.on_sale[0]?.n ?? 0,
      facets: await facetPanel([rows.facets, ...chosen.map((_f, index) => rows[facetKey(index)] as FacetCount[])].flat(), input.facets ?? []),
      pet_types: await petPanel(rows.pets, input.pet_type),
    };
  },

  /** A product page by its public slug. Null when it is not (or no longer) on the shelf. */
  async productBySlug(slug: string) {
    const doc = await StoreProductModel.findOne(
      listedFilter({ 'store.slug': String(slug ?? '').toLowerCase().trim() })
    ).lean();
    if (!doc) return null;
    return productDetail(doc);
  },

  /** Cards for ids the storefront remembers (recently viewed), in the order asked. */
  async productsByIds(ids: string[]) {
    const objectIds = toObjectIds(ids).slice(0, 24);
    const docs = await StoreProductModel.find(listedFilter({ _id: { $in: objectIds } })).lean();
    const byId = new Map(docs.map((d) => [String(d._id), d]));
    return cardsFor(objectIds.map((id) => byId.get(String(id))).filter(Boolean));
  },

  /**
   * "You may also like": products sharing a tag (search keyword) come first,
   * then the same aisle or the same pet — best sellers first within each.
   */
  async related(productId: string, limit = 12) {
    const [self] = toObjectIds([productId]);
    if (!self) return [];
    const doc = await StoreProductModel.findById(self).select('store').lean();
    const listing = listingOf(doc ?? {});
    const cap = Math.min(24, Math.max(1, limit));
    const bySales = { 'store.sold_count': -1, 'store.sort_rank': -1 } as const;
    const tagged = listing.search_keywords.length
      ? await StoreProductModel.find(listedFilter({ _id: { $ne: self }, 'store.search_keywords': { $in: listing.search_keywords } }))
          .sort(bySales)
          .limit(cap)
          .lean()
      : [];
    const or: Record<string, unknown>[] = [];
    if (listing.category_ids.length) or.push({ 'store.category_ids': { $in: listing.category_ids } });
    if (listing.pet_type_ids.length) or.push({ 'store.pet_type_ids': { $in: listing.pet_type_ids } });
    const room = cap - tagged.length;
    const nearby =
      or.length > 0 && room > 0
        ? await StoreProductModel.find(listedFilter({ _id: { $nin: [self, ...tagged.map((t) => t._id)] }, $or: or }))
            .sort(bySales)
            .limit(room)
            .lean()
        : [];
    return cardsFor([...tagged, ...nearby]);
  },

  /** Type-ahead: a handful of products, aisles and brands matching what was typed. */
  async suggest(q: string) {
    const text = String(q ?? '').trim();
    if (text.length < 2) return { products: [], categories: [], brands: [] };
    const r = searchRegex(text);
    const [docs, categories, brands] = await Promise.all([
      StoreProductModel.find(
        listedFilter({ $or: [{ product_name: r }, { 'store.title': r }, { 'store.search_keywords': r }] })
      )
        .sort({ 'store.sold_count': -1 })
        .limit(6)
        .lean(),
      StoreCategoryModel.find({ is_active: true, name: r }).limit(5).lean(),
      StoreBrandModel.find({ is_active: true, name: r }).sort({ sort_order: 1, name: 1 }).limit(5).lean(),
    ]);
    return {
      products: await cardsFor(docs),
      categories: categories.map((c) => ({ id: String(c._id), name: c.name, slug: c.slug })),
      brands: brands.map((b) => ({ id: String(b._id), name: b.name, slug: b.slug, logo_url: b.logo_url })),
    };
  },

  /** Count a product page view — forward-only engagement, never trusted for money. */
  async recordView(productId: string) {
    const [id] = toObjectIds([productId]);
    if (!id) return false;
    const res = await StoreProductModel.updateOne(listedFilter({ _id: id }), { $inc: { 'store.view_count': 1 } });
    return res.modifiedCount > 0;
  },
};

/** The breadcrumb trail to a category: its ancestors, root first. */
async function breadcrumbsFor(categoryId: Types.ObjectId | undefined) {
  if (!categoryId) return [];
  const all = await StoreCategoryModel.find({}).select('_id name slug parent_id').lean();
  const byId = new Map(all.map((c) => [String(c._id), c]));
  const trail: { id: string; name: string; slug: string }[] = [];
  let current = byId.get(String(categoryId));
  let guard = 0;
  while (current && guard < 10) {
    trail.unshift({ id: String(current._id), name: current.name, slug: current.slug });
    current = current.parent_id ? byId.get(String(current.parent_id)) : undefined;
    guard += 1;
  }
  return trail;
}

/** Every image a product page can show, product first, no duplicates. */
function galleryOf(doc: any): string[] {
  const all = [...(doc.images ?? []), ...(doc.variants ?? []).flatMap((v: any) => v.images ?? [])];
  return [...new Set(all.filter(Boolean))];
}

async function productDetail(doc: any) {
  const listing = listingOf(doc);
  const settings = await getStoreSettings();
  const [pets, categories, facets, brand, summary, best] = await Promise.all([
    StorePetTypeModel.find({ _id: { $in: listing.pet_type_ids } }).lean(),
    StoreCategoryModel.find({ _id: { $in: listing.category_ids } }).lean(),
    StoreFacetModel.find({ _id: { $in: listing.facet_values.map((f) => f.facet_id) } }).lean(),
    doc.brand_id ? StoreBrandModel.findOne({ _id: doc.brand_id, is_active: true }).lean() : null,
    productReviewService.summary(String(doc._id)),
    bestsellerIds(),
  ]);
  const variants = (doc.variants ?? []).map((v: any) => toStoreVariant(doc, v));
  const lead = variants.find((v: any) => v.in_stock) ?? variants[0] ?? null;
  const { price, mrp, lowest_price_30d, discount_pct, sale_ends_at } = lead ?? unitPriceOf(doc, null);
  const facetById = new Map(facets.map((f) => [String(f._id), f]));
  return {
    ...toStoreCard(doc, { average: summary.average_rating, count: summary.total }, best.has(String(doc._id))),
    price,
    mrp,
    lowest_price_30d,
    discount_pct,
    sale_ends_at,
    facts: { ...listing.facts, shelf_life_days: doc.shelf_life_days ?? null },
    available: totalAvailable(doc),
    images: galleryOf(doc),
    video_url: listing.video_url,
    description: doc.description ?? '',
    highlights: listing.highlights,
    specifications: listing.specifications.map((s) => ({ label: s.label, value: s.value })),
    ingredients: listing.ingredients,
    feeding_guide: listing.feeding_guide,
    care_instructions: listing.care_instructions,
    options: variantOptionsOf(doc),
    variants,
    default_variant_id: lead?.id ?? null,
    brand: brand
      ? { id: String(brand._id), name: brand.name, slug: brand.slug, logo_url: brand.logo_url, tagline: brand.tagline }
      : null,
    faqs: listing.faqs.map((f) => ({ question: f.question, answer: f.answer })),
    pet_types: pets.map((p) => ({ id: String(p._id), name: p.name, slug: p.slug })),
    categories: categories.map((c) => ({ id: String(c._id), name: c.name, slug: c.slug })),
    breadcrumbs: await breadcrumbsFor(listing.category_ids[0]),
    facets: listing.facet_values
      .map((fv) => {
        const def = facetById.get(String(fv.facet_id));
        if (!def) return null;
        const labels = def.options.filter((o) => fv.values.includes(o.slug)).map((o) => o.label);
        return labels.length ? { name: def.name, values: labels } : null;
      })
      .filter(Boolean),
    cod_available: settings.cod_enabled && listing.cod_available,
    returnable: settings.returns_enabled && listing.returnable,
    return_window_days: listing.return_window_days ?? settings.return_window_days,
    max_per_order: listing.max_per_order || settings.max_qty_per_line,
    min_order_qty: 1,
    weight_volume: '',
    tags: [],
    seo_title: listing.seo_title,
    seo_description: listing.seo_description,
    star_counts: summary.star_counts,
    sold_count: listing.sold_count,
  };
}
