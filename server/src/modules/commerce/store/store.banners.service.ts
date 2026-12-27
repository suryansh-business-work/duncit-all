import {
  STORE_BANNER_ICONS,
  STORE_BANNER_KINDS,
  STORE_BANNER_POSITIONS,
  STORE_BANNER_STYLES,
  STORE_BANNER_THEMES,
  STORE_MARQUEE_DIRECTIONS,
  STORE_MARQUEE_SPEEDS,
  STORE_STRIP_ANIMATIONS,
  StoreBannerModel,
  type IStoreBanner,
  type StoreBannerKind,
} from './storeBanner.model';
import { badInput, checkedLink, cleanList, iso, isStoreLink, notFound, scalarText, toObjectId, toObjectIds } from './store.shared';

type Doc = Record<string, unknown>;

const MAX_PAGES = 30;
/** A path, or a path ending in a star: no spaces, no query, no host. */
const PAGE_PATTERN = /^\/(?!\/)[\w\-/.]*\*?$/;
const HTTPS = 'https://';

const bannerOut = ({ _id, starts_at, ends_at, created_at, updated_at, ...banner }: IStoreBanner) => ({
  ...banner,
  id: String(_id),
  starts_at: iso(starts_at),
  ends_at: iso(ends_at),
});

/** The text of a field, refused when it is longer than its box. */
function words(input: Doc, field: string, max: number): string {
  const value = scalarText(input[field]).trim();
  if (value.length > max) badInput(`${field} is too long: ${max} characters at most`);
  return value;
}

/** One of the listed values; left out, the first. Anything else is refused, never guessed. */
function choice<T extends string>(input: Doc, field: string, allowed: readonly T[], fallback: T = allowed[0]): T {
  const value = input[field] ?? fallback;
  if (!allowed.includes(value as T)) badInput(`${field} must be one of ${allowed.join(', ')}`);
  return value as T;
}

function picture(input: Doc, field: string): string {
  const url = words(input, field, 1000);
  if (url && !url.startsWith(HTTPS)) badInput(`${field} must be an https:// address`);
  return url;
}

function moment(input: Doc, field: string): Date | null {
  if (!input[field]) return null;
  const date = new Date(scalarText(input[field]));
  if (Number.isNaN(date.getTime())) badInput(`${field} is not a date`);
  return date;
}

/** What each kind cannot do without. */
function checkWhole(banner: Omit<IStoreBanner, '_id' | 'sort_order' | 'created_at' | 'updated_at'>) {
  if (!banner.name) badInput('Enter a name');
  if (banner.starts_at && banner.ends_at && banner.ends_at <= banner.starts_at) badInput('The end must come after the start');
  if (banner.kind === 'STRIP') {
    if (!banner.text) badInput('Enter the text of the strip');
    if (Boolean(banner.terms_link) !== Boolean(banner.terms_label)) badInput('Terms need both a link and its words');
    return;
  }
  if (banner.style === 'IMAGE') {
    if (!banner.image_url) badInput('Add the picture');
    if (!banner.image_alt) badInput('Describe the picture for shoppers who cannot see it');
    return;
  }
  if (!banner.heading) badInput('Enter a heading');
  if (banner.link && !banner.link_label) badInput('Enter the words on the button');
}

function bannerFields(input: Doc) {
  const pages = cleanList((input.pages ?? []) as string[], MAX_PAGES);
  const wrong = pages.find((page) => !PAGE_PATTERN.test(page));
  if (wrong) badInput(`"${wrong}" is not a page of the store: start it with /, and end it with * for every page under it`);
  const fields = {
    kind: choice(input, 'kind', STORE_BANNER_KINDS),
    name: words(input, 'name', 80),
    is_active: input.is_active === true,
    dismissible: input.dismissible !== false,
    theme: choice(input, 'theme', STORE_BANNER_THEMES),
    text: words(input, 'text', 160),
    icon: choice(input, 'icon', STORE_BANNER_ICONS),
    link: checkedLink('The link', words(input, 'link', 500), isStoreLink),
    link_label: words(input, 'link_label', 40),
    terms_link: checkedLink('The terms link', words(input, 'terms_link', 500), isStoreLink),
    terms_label: words(input, 'terms_label', 40),
    animation: choice(input, 'animation', STORE_STRIP_ANIMATIONS),
    marquee_speed: choice(input, 'marquee_speed', STORE_MARQUEE_SPEEDS, 'NORMAL'),
    marquee_direction: choice(input, 'marquee_direction', STORE_MARQUEE_DIRECTIONS),
    pages,
    position: choice(input, 'position', STORE_BANNER_POSITIONS),
    style: choice(input, 'style', STORE_BANNER_STYLES),
    heading: words(input, 'heading', 120),
    body: words(input, 'body', 400),
    image_url: picture(input, 'image_url'),
    mobile_image_url: picture(input, 'mobile_image_url'),
    dark_image_url: picture(input, 'dark_image_url'),
    dark_mobile_image_url: picture(input, 'dark_mobile_image_url'),
    image_alt: words(input, 'image_alt', 160),
    starts_at: moment(input, 'starts_at'),
    ends_at: moment(input, 'ends_at'),
  };
  checkWhole(fields);
  return fields;
}

const ORDER = { sort_order: 1, _id: 1 } as const;

/** What the storefront draws right now: switched on and inside its dates, in the operator's order. */
export async function storeLiveBanners() {
  const now = new Date();
  const rows = await StoreBannerModel.find({
    is_active: true,
    $and: [{ $or: [{ starts_at: null }, { starts_at: { $lte: now } }] }, { $or: [{ ends_at: null }, { ends_at: { $gt: now } }] }],
  })
    .sort(ORDER)
    .lean<IStoreBanner[]>();
  return rows.map(bannerOut);
}

export const storeAdminBannersService = {
  async list(kind: StoreBannerKind) {
    const rows = await StoreBannerModel.find({ kind }).sort(ORDER).lean<IStoreBanner[]>();
    return rows.map(bannerOut);
  },

  /** Create (no id) or save the whole banner. A strip stays a strip and a page banner a page banner. */
  async save(id: string | null | undefined, input: Doc) {
    const fields = bannerFields(input);
    if (!id) {
      const created = await StoreBannerModel.create({ ...fields, sort_order: await StoreBannerModel.countDocuments({ kind: fields.kind }) });
      return bannerOut(created.toObject());
    }
    const saved = await StoreBannerModel.findOneAndUpdate({ _id: toObjectId(id), kind: fields.kind }, { $set: fields }, { new: true, runValidators: true }).lean<IStoreBanner>();
    return saved ? bannerOut(saved) : notFound('That banner no longer exists');
  },

  async remove(id: string) {
    await StoreBannerModel.deleteOne({ _id: toObjectId(id) });
    return true;
  },

  async reorder(ids: string[]) {
    await Promise.all(toObjectIds(ids).map((_id, index) => StoreBannerModel.updateOne({ _id }, { $set: { sort_order: index } })));
    return true;
  },
};
