import type { IStoreHomeSection, IStoreSectionItem } from './storeMerch.model';
import { StoreProductModel } from './storeProduct.model';
import type { IStoreSettings } from './storeSettings.model';

/** A file of the storefront's own art, as this environment serves it. */
export type ArtUrl = (file: string) => string;
export type SectionDraft = Partial<Omit<IStoreHomeSection, 'items'>> & { items?: Partial<IStoreSectionItem>[] };

const PUPPY_FOOD = 'dog-food';
const HARNESS = 'duncit-dog-harness';
/** The four products the page opens its shelf with, by their page slug. */
const PICKS = [PUPPY_FOOD, 'duncit-stainless-steel-pet-bowl', 'duncit-chicken-jerky-dog-treats', HARNESS];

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

const heroOf = (art: ArtUrl, { products }: Shelf): SectionDraft => ({
  kind: 'HERO_SLIDER',
  title: 'Featured',
  items: [
    ...(products.has(HARNESS) ? [slideOf(art, HERO_SLIDES.walk)] : []),
    { ...slideOf(art, HERO_SLIDES.meal), ...(products.has(PUPPY_FOOD) ? {} : { cta_label: 'Shop food', link: '/shop' }) },
    slideOf(art, HERO_SLIDES.home),
  ],
});

/** The round shortcuts under the hero: each opens a pet, an aisle or a search of the shelf. */
const SHORTCUTS = [
  { title: 'Dogs', art: 'icon-dog.webp', link: '/pet/dogs' },
  { title: 'Cats', art: 'icon-cat.webp', link: '/pet/cats' },
  { title: 'Dog food', art: 'circle-dog-food.webp', link: '/c/pet-food' },
  { title: 'Cat food', art: 'circle-cat-food.webp', link: '/c/cat-foods' },
  { title: 'Treats', art: 'circle-treats.webp', link: '/search?q=treats' },
  { title: 'Toys', art: 'circle-toys.webp', link: '/search?q=toy' },
  { title: 'Collars', art: 'circle-collars.webp', link: '/search?q=collar' },
  { title: 'Harnesses', art: 'circle-harnesses.webp', link: '/search?q=harness' },
  { title: 'Winter wear', art: 'circle-wear.webp', link: '/search?q=sweater' },
  { title: 'Grooming', art: 'circle-grooming.webp', link: '/search?q=wipes' },
] as const;

const shortcutsOf = (art: ArtUrl): SectionDraft => ({
  kind: 'CATEGORY_ICONS',
  title: 'Shop by category',
  items: SHORTCUTS.map(({ art: file, ...words }) => ({ ...words, ...cutOut(art(file)) })),
});

/** Why shop here: only what the store's own settings promise today. */
const trustOf = (art: ArtUrl, settings: Pick<IStoreSettings, 'free_shipping_above' | 'returns_enabled'>): SectionDraft => {
  const point = (icon: string, title: string, subtitle: string) => ({ title, subtitle, ...cutOut(art(`icon-${icon}.svg`)) });
  return {
    kind: 'TRUST_BAND',
    title: 'Loved by pets. Easy on their people.',
    items: [
      point('care', 'Made by Duncit', 'Food, gear and care'),
      ...(settings.free_shipping_above > 0 ? [point('delivery', 'Free delivery', 'On bigger baskets')] : []),
      ...(settings.returns_enabled ? [point('returns', 'Easy returns', 'From your order page')] : []),
      point('track', 'Tracked orders', 'All the way home'),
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

const picksOf = ({ products }: Shelf): SectionDraft[] => {
  const product_ids = PICKS.flatMap((slug) => products.get(slug) ?? []);
  return product_ids.length > 0 ? [{ kind: 'PRODUCT_SLIDER', title: 'Start with these', product_source: 'MANUAL', product_ids, product_limit: PICKS.length }] : [];
};

/**
 * The home page: eight bands at most, because shoppers stop scrolling early. A
 * band with nothing in it (no combo, no review yet) does not show.
 */
export async function designSections(art: ArtUrl, settings: Pick<IStoreSettings, 'free_shipping_above' | 'returns_enabled'>): Promise<SectionDraft[]> {
  const products = await StoreProductModel.find({ 'store.slug': { $in: PICKS } }).select('store.slug').lean();
  const shelf: Shelf = { products: new Map(products.map((p) => [p.store.slug, p._id])) };
  return [
    heroOf(art, shelf),
    shortcutsOf(art),
    ...picksOf(shelf),
    { kind: 'COMBOS', title: 'Better together', subtitle: 'Add the set and the saving comes off by itself.', product_limit: 3 },
    { kind: 'BREEDS', title: 'Which one is yours?', subtitle: 'Tap your breed. See how many homes have one.', product_limit: 12 },
    trustOf(art, settings),
    { kind: 'BLOG', title: 'Pet care, made easier' },
    { kind: 'REVIEWS', title: 'What pet parents say' },
  ];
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
