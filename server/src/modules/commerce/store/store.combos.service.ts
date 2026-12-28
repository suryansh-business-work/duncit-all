import { comboSaving } from './store.combos.pricing';
import { lineOut, resolveStoreLines, type StoreLine } from './store.pricing';
import { badInput, iso, notFound, round2, scalarText, slugify, toObjectId, toObjectIds } from './store.shared';
import { StoreComboModel, STORE_COMBO_OFFER_TYPES, liveCombo, type IStoreCombo, type IStoreComboItem, type StoreComboOfferType } from './storeCombo.model';
import { StoreProductModel, type IStoreProduct } from './storeProduct.model';
import { getStoreSettings } from './storeSettings.model';
import { findVariant } from './store.product';

type Doc = Record<string, unknown>;

const ORDER = { sort_order: 1, _id: 1 } as const;
const MAX_ITEMS = 6;
const MAX_QTY = 10;
const MAX_LISTED = 48;

/** A combo with its set priced from the products as they stand today. */
const comboOut = (combo: IStoreCombo, lines: StoreLine[]) => {
  const items_total = round2(lines.reduce((sum, l) => sum + l.unit_cost * l.requested_qty, 0));
  const saving = comboSaving(combo, items_total);
  return {
    id: String(combo._id),
    name: combo.name,
    slug: combo.slug,
    description: combo.description,
    image_url: combo.image_url,
    offer_type: combo.offer_type,
    offer_value: combo.offer_value,
    allow_coupon: combo.allow_coupon,
    items: lines.map((line) => ({ ...lineOut(line), image_url: line.cover_url, quantity: line.requested_qty })),
    items_total,
    price: round2(items_total - saving),
    saving,
    /** Every product is on the shelf with enough units for one set. */
    available: lines.length > 0 && lines.every((l) => !l.issue),
    starts_at: iso(combo.starts_at),
    ends_at: iso(combo.ends_at),
    is_active: combo.is_active,
    sort_order: combo.sort_order,
  };
};

async function pricedCombos(combos: IStoreCombo[]) {
  const settings = await getStoreSettings();
  const lines = await resolveStoreLines(combos.flatMap((c) => c.items), settings);
  let at = 0;
  return combos.map((combo) => {
    const own = lines.slice(at, at + combo.items.length);
    at += combo.items.length;
    return comboOut(combo, own);
  });
}

/** Only what a shopper can really get: it saves something, and every product is still on the shelf. */
const worthShowing = (c: ReturnType<typeof comboOut>) => c.saving > 0 && c.items.every((i) => i.issue !== 'UNAVAILABLE' && i.issue !== 'VARIANT_GONE');

/** What shoppers see: live combos that save something and whose products are all on the shelf. */
export async function storeCombos(limit = MAX_LISTED) {
  const rows = await StoreComboModel.find(liveCombo()).sort(ORDER).limit(MAX_LISTED).lean<IStoreCombo[]>();
  const shown = (await pricedCombos(rows)).filter(worthShowing);
  return shown.slice(0, Math.max(1, limit));
}

/** One live combo by its page address; null when there is none to show. */
export async function storeComboBySlug(slug: string) {
  const row = await StoreComboModel.findOne({ ...liveCombo(), slug: scalarText(slug).toLowerCase().trim() }).lean<IStoreCombo>();
  const [combo] = await pricedCombos(row ? [row] : []);
  return combo && worthShowing(combo) ? combo : null;
}

/** The live combo a shopper asked to put in the cart. */
export async function liveComboById(id: string) {
  const combo = await StoreComboModel.findOne({ ...liveCombo(), _id: toObjectId(id) }).lean<IStoreCombo>();
  return combo ?? badInput('This combo has ended');
}

function dateOf(input: Doc, field: string): Date | null {
  if (!input[field]) return null;
  const date = new Date(scalarText(input[field]));
  if (Number.isNaN(date.getTime())) badInput(`${field} is not a date`);
  return date;
}

function wordsOf(input: Doc, field: string, max: number): string {
  const value = scalarText(input[field]).trim();
  if (value.length > max) badInput(`${field} is too long: ${max} characters at most`);
  return value;
}

/** The set as sent, each product checked against the catalogue. */
async function itemsOf(input: Doc): Promise<IStoreComboItem[]> {
  const sent = Array.isArray(input.items) ? (input.items as Doc[]) : [];
  if (sent.length > MAX_ITEMS) badInput(`A combo holds at most ${MAX_ITEMS} products`);
  const products = await StoreProductModel.find({ _id: { $in: toObjectIds(sent.map((i) => i.product_id)) } }).lean<IStoreProduct[]>();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const items = sent.map((item) => {
    const product = byId.get(scalarText(item.product_id));
    if (!product) return badInput('A product in this combo no longer exists');
    const variant_id = scalarText(item.variant_id);
    const hasVariants = product.variants.length > 0;
    if (hasVariants && !findVariant(product, variant_id)) badInput(`Choose the size or colour of ${product.product_name}`);
    const qty = Number(item.qty ?? 1);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) badInput(`The quantity of ${product.product_name} must be 1 to ${MAX_QTY}`);
    return { product_id: product._id, variant_id: hasVariants ? variant_id : '', qty };
  });
  if (new Set(items.map((i) => `${String(i.product_id)}:${i.variant_id}`)).size !== items.length) badInput('A product is in this combo twice: raise its quantity instead');
  if (items.reduce((sum, i) => sum + i.qty, 0) < 2) badInput('A combo needs at least two products, or two of one');
  return items;
}

function offerOf(input: Doc): { offer_type: StoreComboOfferType; offer_value: number } {
  const offer_type = STORE_COMBO_OFFER_TYPES.find((type) => type === input.offer_type) ?? 'PERCENT';
  const offer_value = Number(input.offer_value);
  if (!(offer_value >= 1)) badInput('Enter the offer');
  if (offer_type === 'PERCENT' && offer_value > 90) badInput('A combo can take at most 90% off');
  return { offer_type, offer_value: round2(offer_value) };
}

export const storeAdminCombosService = {
  async list() {
    return pricedCombos(await StoreComboModel.find({}).sort(ORDER).lean<IStoreCombo[]>());
  },

  /** Create (no id) or save the whole combo. */
  async save(id: string | null | undefined, input: Doc) {
    const name = wordsOf(input, 'name', 100);
    if (!name) badInput('Give the combo a name');
    const _id = toObjectId(id);
    const slug = slugify(scalarText(input.slug) || name);
    if (!slug) badInput('Enter a URL key');
    if (await StoreComboModel.exists({ slug, _id: { $ne: _id } })) badInput(`The URL key "${slug}" is already used, choose another`);
    const image_url = wordsOf(input, 'image_url', 1000);
    if (image_url && !image_url.startsWith('https://')) badInput('image_url must be an https:// address');
    const starts_at = dateOf(input, 'starts_at');
    const ends_at = dateOf(input, 'ends_at');
    if (starts_at && ends_at && ends_at <= starts_at) badInput('The combo must end after it starts');
    const fields = {
      name,
      slug,
      description: wordsOf(input, 'description', 400),
      image_url,
      ...offerOf(input),
      allow_coupon: input.allow_coupon === true,
      items: await itemsOf(input),
      starts_at,
      ends_at,
      is_active: input.is_active !== false,
    };
    const [priced] = await pricedCombos([{ ...fields, _id: _id ?? undefined, sort_order: 0 } as IStoreCombo]);
    if (priced.saving <= 0) badInput(`These products cost ${priced.items_total} together: the combo must cost less`);
    const saved = id
      ? await StoreComboModel.findByIdAndUpdate(_id, { $set: fields }, { new: true, runValidators: true }).lean<IStoreCombo>()
      : (await StoreComboModel.create({ ...fields, sort_order: await StoreComboModel.countDocuments() })).toObject();
    if (!saved) return notFound('That combo no longer exists');
    return (await pricedCombos([saved]))[0];
  },

  async remove(id: string) {
    await StoreComboModel.deleteOne({ _id: toObjectId(id) });
    return true;
  },

  async reorder(ids: string[]) {
    await Promise.all(toObjectIds(ids).map((_id, index) => StoreComboModel.updateOne({ _id }, { $set: { sort_order: index } })));
    return true;
  },
};
