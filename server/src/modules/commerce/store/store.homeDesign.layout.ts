import type { IStoreHomeSection, IStoreSectionItem } from './storeMerch.model';
import { StoreProductModel } from './storeProduct.model';
import type { IStoreSettings } from './storeSettings.model';
import { StoreCategoryModel, StorePetTypeModel } from './storeTaxonomy.model';

/** A file of the storefront's own art, as this environment serves it. */
export type ArtUrl = (file: string) => string;
export type SectionDraft = Partial<Omit<IStoreHomeSection, 'items'>> & { items?: Partial<IStoreSectionItem>[] };

const PUPPY_FOOD = 'dog-food';
const DOG_HARNESS = 'duncit-dog-harness';
const CAT_HARNESS = 'duncit-cat-harness';
const DOG_WIPES = 'duncit-dog-wipes';
/** The pet types the design has its own picture for. */
const PET_ART: Record<string, string> = { dogs: 'dogs.webp', cats: 'cats.webp' };

const productLink = (slug: string) => `/p/${slug}`;

/** A cut-out has no background of its own, so one file serves the light and the dark look. */
const cutOut = (url: string) => ({ image_url: url, dark_image_url: url });

interface Shelf {
  /** Listed products by their page slug. */
  products: Map<string, IStoreHomeSection['product_ids'][number]>;
  /** The live categories' page slugs. */
  aisles: ReadonlySet<string>;
}

const slideOf = (art: ArtUrl, name: string, words: Partial<IStoreSectionItem>): Partial<IStoreSectionItem> => ({
  ...words,
  ...cutOut(art(`hero-${name}.webp`)),
});

/** The hero: the food first, then each harness while the store sells it. */
const heroOf = (art: ArtUrl, { products }: Shelf): SectionDraft => ({
  kind: 'HERO_SLIDER',
  title: 'Featured',
  items: [
    slideOf(art, 'food', {
      title: 'Good food. Happy tails.',
      subtitle: 'Everyday meals and gear for dogs and cats, made by Duncit.',
      cta_label: 'Shop bestsellers',
      link: '/shop?sort=BESTSELLING',
    }),
    ...(products.has(DOG_HARNESS)
      ? [slideOf(art, 'walk', { title: 'Made for every walk', subtitle: 'A padded harness that stays put, from the park to the hills.', cta_label: 'See the dog harness', link: productLink(DOG_HARNESS) })]
      : []),
    ...(products.has(CAT_HARNESS)
      ? [slideOf(art, 'cats', { title: 'Big adventures, little paws', subtitle: 'A light mesh harness for cats who like the view outside.', cta_label: 'See the cat harness', link: productLink(CAT_HARNESS) })]
      : []),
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

/** One tile per pet, with the design's picture where it has one and the pet's own otherwise. */
async function petsOf(art: ArtUrl): Promise<SectionDraft> {
  const pets = await StorePetTypeModel.find({ is_active: true }).sort({ sort_order: 1, name: 1 }).lean();
  return {
    kind: 'PET_TYPES',
    title: 'Shop for your dog or cat',
    items: pets.map((pet) => ({
      title: pet.name,
      link: `/pet/${pet.slug}`,
      ...(PET_ART[pet.slug] ? cutOut(art(PET_ART[pet.slug])) : { image_url: pet.image_url }),
    })),
  };
}

const RANGES = [
  { slug: 'pet-food', art: 'range-dog-food.webp', title: 'Dog food', subtitle: 'Dry bags and wet pouches, for puppies and grown-ups.', cta_label: 'Shop dog food' },
  { slug: 'cat-foods', art: 'range-cat-food.webp', title: 'Cat food', subtitle: 'Real fish, crunchy or in gravy.', cta_label: 'Shop cat food' },
  { slug: 'dogs-accessories', art: 'range-dog-gear.webp', title: 'Dog gear', subtitle: 'Collars, leashes, harnesses, beds and toys.', cta_label: 'Shop dog gear' },
  { slug: 'cat-accessories', art: 'range-cat-gear.webp', title: 'Cat gear', subtitle: 'Collars with a bell, harnesses and things to scratch.', cta_label: 'Shop cat gear' },
] as const;

const rangesOf = (art: ArtUrl, { aisles }: Shelf): SectionDraft[] => {
  const items = RANGES.filter((range) => aisles.has(range.slug)).map(({ slug, art: file, ...words }) => ({ ...words, link: `/c/${slug}`, ...cutOut(art(file)) }));
  return items.length > 0 ? [{ kind: 'RANGE_SHOWCASE', title: 'Shop by aisle', items }] : [];
};

const puppyOf = ({ products }: Shelf): SectionDraft[] => {
  const puppy = products.get(PUPPY_FOOD);
  if (!puppy) return [];
  return [
    {
      kind: 'PRODUCT_FEATURE',
      title: 'Puppy food, real chicken first',
      subtitle: 'Then egg and milk. No soya, corn, gluten or fillers.',
      product_ids: [puppy],
      items: [
        { title: '30%', subtitle: 'protein' },
        { title: '39', subtitle: 'essential nutrients' },
        { title: '4', subtitle: 'pack sizes' },
      ],
    },
  ];
};

const PROMOS = [
  { slug: DOG_HARNESS, art: 'photo-dog-harness.jpg' },
  { slug: CAT_HARNESS, art: 'photo-cat-harness.jpg' },
  { slug: DOG_WIPES, art: 'photo-dog-wipes.jpg' },
] as const;

/** The design's photos; each name and price is its product's own of the day. */
const promosOf = (art: ArtUrl, { products }: Shelf): SectionDraft[] => {
  const items = PROMOS.filter((promo) => products.has(promo.slug)).map((promo) => ({ link: productLink(promo.slug), image_url: art(promo.art) }));
  return items.length > 0 ? [{ kind: 'PROMO_BANNERS', title: 'Out all day, clean by dinner', items }] : [];
};

const FAQS = [
  ['How do I find the right collar or harness size?', 'Measure around the neck for a collar and around the widest part of the chest for a harness. Two fingers should slide under the strap. Each product page lists its sizes.'],
  ['How do I switch my pet to a new food?', 'Go slowly, over about a week. Start with a little of the new food mixed into the old one and add more each day. If your pet has a health condition, ask your vet first.'],
  ['Where is my order?', 'Open Track an order at the bottom of any page. If you are signed in, every order and its status is also in your account.'],
  ['Can I send something back?', 'Start a return from the order in your account. The Returns & refunds page has the time limit and the items that cannot come back.'],
  ['What is a pet pod?', 'A small meetup for pets and their people: a walk, a playdate or a grooming day. You book a seat on Duncit and come along with your pet.'],
] as const;

/** Every band of the design, top to bottom, leaving out the ones this store has nothing for. */
export async function designSections(art: ArtUrl, settings: Pick<IStoreSettings, 'free_shipping_above' | 'returns_enabled'>): Promise<SectionDraft[]> {
  const [products, categories] = await Promise.all([
    StoreProductModel.find({ 'store.slug': { $in: [PUPPY_FOOD, DOG_HARNESS, CAT_HARNESS, DOG_WIPES] } }).select('store.slug').lean(),
    StoreCategoryModel.find({ is_active: true }).select('slug').lean(),
  ]);
  const shelf: Shelf = { products: new Map(products.map((p) => [p.store.slug, p._id])), aisles: new Set(categories.map((c) => c.slug)) };
  return [
    heroOf(art, shelf),
    shortcutsOf(art),
    await petsOf(art),
    { kind: 'PRODUCT_TABS', title: 'Trending products' },
    trustOf(art, settings),
    ...rangesOf(art, shelf),
    ...puppyOf(shelf),
    ...promosOf(art, shelf),
    {
      kind: 'VIDEO',
      items: [
        {
          title: 'Less scrolling. More living.',
          subtitle: 'Duncit gets people off the phone and out together. For the ones on four legs, that means better walks, better bowls and a few more friends at the park.',
          ...cutOut(art('video-poster.webp')),
          video_url: art('duncit-pets.mp4'),
          cta_label: 'About Duncit',
          link: '/pages/about',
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
    { kind: 'REVIEWS', title: 'What pet parents say' },
    { kind: 'BLOG', title: 'Pet parenting, made easier' },
    { kind: 'FAQS', title: 'Good to know', items: FAQS.map(([title, subtitle]) => ({ title, subtitle })) },
    { kind: 'PET_PODS', title: 'Pet pods', subtitle: 'Small meetups for pets and their people, booked on Duncit.' },
  ];
}
