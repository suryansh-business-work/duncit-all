import type { IStoreHomeSection, IStoreSectionItem } from './storeMerch.model';
import { StoreProductModel } from './storeProduct.model';
import type { IStoreSettings } from './storeSettings.model';

/** A file of the storefront's own art, as this environment serves it. */
export type ArtUrl = (file: string) => string;
export type SectionDraft = Partial<Omit<IStoreHomeSection, 'items'>> & { items?: Partial<IStoreSectionItem>[] };

const PUPPY_FOOD = 'dog-food';
const HARNESS = 'duncit-dog-harness';
/** The four products the page opens its shelf with, by their page slug. */
const PICKS = [PUPPY_FOOD, HARNESS, 'duncit-dog-wipes', 'duncit-winter-knit-dog-sweater'];

const productLink = (slug: string) => `/p/${slug}`;

/** A cut-out has no background of its own, so one file serves the light and the dark look. */
const cutOut = (url: string) => ({ image_url: url, dark_image_url: url });

interface Shelf {
  /** Listed products by their page slug. */
  products: Map<string, IStoreHomeSection['product_ids'][number]>;
}

/** The hero: each slide names itself on its tab, opens with a question a pet parent has, and has one place to answer it. */
export const HERO_SLIDES = {
  walk: { eyebrow: 'Walks', title: 'Pulls on every walk?', subtitle: 'A harness spreads the tug across the chest, not the neck.', cta_label: 'See the harness', link: productLink(HARNESS), art: 'hero-harness.webp' },
  meal: { eyebrow: 'Meals', title: 'Puppy won’t finish the bowl?', subtitle: 'Real chicken first, then egg and milk. Start with a small pack.', cta_label: 'Try the small pack', link: productLink(PUPPY_FOOD), art: 'hero-meal.webp' },
  home: { eyebrow: 'Breeds', title: 'Who’s at home with you?', subtitle: 'Tap your breed and see how many others have one.', cta_label: 'Find your breed', link: '/breeds', art: 'hero-home.webp' },
} as const;

export const slideOf = (art: ArtUrl, { art: file, ...words }: (typeof HERO_SLIDES)[keyof typeof HERO_SLIDES]) => ({ ...words, ...cutOut(art(file)) });

/** The one slide the home page opens with: the puppy food, its claim as printed on the pack. */
const PUPPY_SLIDE = {
  eyebrow: 'Duncit puppy food · Chicken, egg & milk',
  title: 'Raised on real chicken.',
  subtitle: '30% protein, 39 essential nutrients, with DHA and colostrum.',
  cta_label: 'Shop puppy food',
  link: productLink(PUPPY_FOOD),
} as const;

const heroOf = (art: ArtUrl, { products }: Shelf): SectionDraft => ({
  kind: 'HERO_SLIDER',
  title: 'Featured',
  items: [
    products.has(PUPPY_FOOD)
      ? { ...PUPPY_SLIDE, ...cutOut(art('hero-puppy.webp')), mobile_image_url: art('hero-puppy-sm.webp'), dark_mobile_image_url: art('hero-puppy-sm.webp') }
      : slideOf(art, HERO_SLIDES.home),
  ],
});

/** The round shortcuts under the hero: each opens an aisle or a search of the shelf. */
const SHORTCUTS = [
  { title: 'Dog food', art: 'circle-dog-food.webp', link: '/c/pet-food' },
  { title: 'Cat food', art: 'circle-cat-food.webp', link: '/c/cat-foods' },
  { title: 'Harness', art: 'circle-harnesses.webp', link: '/search?q=harness' },
  { title: 'Collars', art: 'circle-collars.webp', link: '/search?q=collar' },
  { title: 'Wear', art: 'circle-wear.webp', link: '/search?q=sweater' },
  { title: 'Toys', art: 'circle-toys.webp', link: '/search?q=toy' },
  { title: 'Treats', art: 'circle-treats.webp', link: '/search?q=treats' },
  { title: 'Grooming', art: 'circle-grooming.webp', link: '/search?q=wipes' },
] as const;

const shortcutsOf = (art: ArtUrl): SectionDraft => ({
  kind: 'CATEGORY_ICONS',
  title: 'Shop by category',
  items: SHORTCUTS.map(({ art: file, ...words }) => ({ ...words, ...cutOut(art(file)) })),
});

const picksOf = ({ products }: Shelf): SectionDraft[] => {
  const product_ids = PICKS.flatMap((slug) => products.get(slug) ?? []);
  return product_ids.length > 0 ? [{ kind: 'PRODUCT_SLIDER', title: 'The essentials', product_source: 'MANUAL', product_ids, product_limit: PICKS.length }] : [];
};

/** The two photo banners; the harness one prints that product's live price where its words say {price}. */
const bannersOf = (art: ArtUrl, { products }: Shelf): SectionDraft => ({
  kind: 'PROMO_BANNERS',
  items: [
    ...(products.has(HARNESS) ? [{ title: 'For the walk', subtitle: 'Harness {price}', link: productLink(HARNESS), ...cutOut(art('photo-dog-harness.webp')) }] : []),
    { title: 'For your cat', subtitle: 'Cat gear and food', link: '/c/cat-foods', ...cutOut(art('photo-cat-harness.webp')) },
  ],
});

/** What a kilo of puppy food costs in each pack, when the store sells it. */
const packsOf = ({ products }: Shelf): SectionDraft[] => {
  const food = products.get(PUPPY_FOOD);
  return food ? [{ kind: 'PACK_VALUE', product_ids: [food] }] : [];
};

const communityOf = (art: ArtUrl): SectionDraft => ({
  kind: 'RANGE_SHOWCASE',
  items: [{ title: 'Your dog has a social life now', subtitle: 'Meet pet parents near you at Duncit Pet pods.', cta_label: 'Explore Pet pods', link: '/pet-pods', ...cutOut(art('community-pods.webp')) }],
});

type Promises = Pick<IStoreSettings, 'free_shipping_above' | 'returns_enabled' | 'return_window_days' | 'cod_enabled'>;

/** Why shop here: only what the store's own settings promise today. */
const promisesOf = (art: ArtUrl, settings: Promises, currency: string): SectionDraft => {
  const point = (icon: string, title: string, subtitle: string) => ({ title, subtitle, ...cutOut(art(`icon-${icon}.svg`)) });
  return {
    kind: 'USP_STRIP',
    items: [
      ...(settings.free_shipping_above > 0 ? [point('delivery', 'Free delivery', `On orders ${currency}${settings.free_shipping_above}+`)] : []),
      ...(settings.returns_enabled ? [point('returns', `${settings.return_window_days}-day returns`, 'From delivery')] : []),
      settings.cod_enabled ? point('pay', 'Pay your way', 'Online or cash on delivery') : point('pay', 'Pay online', 'Secure online payment'),
    ],
  };
};

const FAQS = [
  ['How do I find the right collar or harness size?', 'Measure around the neck for a collar and around the widest part of the chest for a harness. Two fingers should slide under the strap. Each product page lists its sizes.'],
  ['How do I switch my pet to a new food?', 'Go slowly, over about a week. Start with a little of the new food mixed into the old one and add more each day. If your pet has a health condition, ask your vet first.'],
  ['Where is my order?', 'Open Track an order at the bottom of any page. If you are signed in, every order and its status is also in your account.'],
  ['Can I send something back?', 'Start a return from the order in your account. The Returns & refunds page has the time limit and the items that cannot come back.'],
  ['What is a pet pod?', 'A small meetup for pets and their people: a walk, a playdate or a grooming day. You book a seat on Duncit and come along with your pet.'],
] as const;

/** The home page, band for band as the approved design draws it. A band the shelf cannot fill is left out. */
export async function designSections(art: ArtUrl, settings: Promises, currency: string): Promise<SectionDraft[]> {
  const products = await StoreProductModel.find({ 'store.slug': { $in: PICKS } }).select('store.slug').lean();
  const shelf: Shelf = { products: new Map(products.map((p) => [p.store.slug, p._id])) };
  return [heroOf(art, shelf), shortcutsOf(art), ...picksOf(shelf), bannersOf(art, shelf), ...packsOf(shelf), communityOf(art), promisesOf(art, settings, currency)];
}

/** The About page: the bands that tell the store's story, moved off the home page. */
export const aboutSections = (art: ArtUrl): SectionDraft[] => [
  {
    kind: 'VIDEO',
    items: [
      {
        title: 'Less scrolling. More living.',
        subtitle: 'Duncit gets people off the phone and out together. For the ones on four legs, that means better walks, better bowls and a few more friends at the park.',
        ...cutOut(art('video-poster.webp')),
        video_url: art('duncit-pets.mp4'),
      },
    ],
  },
  {
    kind: 'RANGE_SHOWCASE',
    title: 'Real pets. Real meetups.',
    items: [
      { title: 'Pet pods', subtitle: 'Small walks, playdates and grooming days near you, booked on Duncit.', cta_label: 'See pet pods', link: '/pet-pods', ...cutOut(art('community-pods.webp')) },
      { title: 'Host a meetup', subtitle: 'Know a good park? Bring a few pet people together and we help with the rest.', cta_label: 'Talk to us', link: '/contact', ...cutOut(art('community-host.webp')) },
    ],
  },
  { kind: 'EARN_PROMO', title: 'Work with Duncit', subtitle: 'For venues, hosts, club admins and freelancers.' },
  { kind: 'FAQS', title: 'Good to know', items: FAQS.map(([title, subtitle]) => ({ title, subtitle })) },
];
