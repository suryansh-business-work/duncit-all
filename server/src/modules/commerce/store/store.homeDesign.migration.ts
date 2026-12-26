import { getUrlConfigs } from '@config/url-configs';
import { ClubModel } from '@modules/clubs/club/club.model';
import { StoreHomeSectionModel, type IStoreHomeSection, type IStoreSectionItem } from './storeMerch.model';
import { StoreProductModel } from './storeProduct.model';
import { StoreSettingsModel } from './storeSettings.model';
import { StorePetTypeModel } from './storeTaxonomy.model';

/** The cream-and-ink home page. A later redesign that lays the sections out again takes the next number. */
const DESIGN = 1;

const PUPPY_FOOD = 'dog-food';
const SWEATER = 'duncit-winter-knit-dog-sweater';
const PROMO_SLUGS = ['duncit-waterproof-dog-raincoat', 'duncit-cosy-orthopaedic-pet-bed', 'duncit-feather-teaser-wand-cat-toy'];
const GROOMING_CLUB = 'pawfect-grooming-club';
/** The pet types the design has its own photo for. */
const PET_ART: Record<string, string> = { dogs: 'dogs.jpg', cats: 'cats.jpg' };

type Draft = Partial<Omit<IStoreHomeSection, 'items'>> & { items?: Partial<IStoreSectionItem>[] };

const productLink = (slug: string) => `/p/${slug}`;

/** The hero: bestsellers, then the sweater while the store sells it. */
const heroOf = (art: (file: string) => string, listed: ReadonlySet<string>): Draft => ({
  kind: 'HERO_SLIDER',
  title: 'Featured',
  items: [
    {
      title: "Pet products we'd actually buy for our own",
      subtitle: 'Food, toys and everyday gear for dogs and cats.',
      cta_label: 'Shop bestsellers',
      link: '/shop?sort=BESTSELLING',
      image_url: art('hero-bestsellers.jpg'),
      mobile_image_url: art('hero-bestsellers-phone.jpg'),
    },
    ...(listed.has(SWEATER)
      ? [
          {
            title: 'Your pet deserves better than \u201cgood enough\u201d',
            subtitle: 'Winter knits for cold mornings.',
            cta_label: 'See the sweater',
            link: productLink(SWEATER),
            image_url: art('hero-sweater.jpg'),
            mobile_image_url: art('hero-sweater-phone.jpg'),
          },
        ]
      : []),
  ],
});

/** One tile per pet, with the design's photo where it has one and the pet's own otherwise. */
async function petsOf(art: (file: string) => string): Promise<Draft> {
  const pets = await StorePetTypeModel.find({ is_active: true }).sort({ sort_order: 1, name: 1 }).lean();
  return {
    kind: 'PET_TYPES',
    title: 'Shop for your dog or cat',
    items: pets.map((pet) => ({
      title: pet.name,
      link: `/pet/${pet.slug}`,
      image_url: PET_ART[pet.slug] ? art(PET_ART[pet.slug]) : pet.image_url,
    })),
  };
}

/** Every band of the design, top to bottom, leaving out the ones whose products this store does not list. */
async function designSections(art: (file: string) => string): Promise<Draft[]> {
  const products = await StoreProductModel.find({ 'store.slug': { $in: [PUPPY_FOOD, SWEATER, ...PROMO_SLUGS] } })
    .select('store.slug')
    .lean();
  const idOf = new Map(products.map((p) => [String(p.store?.slug), p._id]));
  const puppy = idOf.get(PUPPY_FOOD);
  const promos = PROMO_SLUGS.filter((slug) => idOf.has(slug));
  return [
    heroOf(art, new Set(idOf.keys())),
    await petsOf(art),
    { kind: 'PRODUCT_SLIDER', title: 'Bestsellers', product_source: 'BESTSELLING' },
    ...(puppy
      ? [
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
          } satisfies Draft,
        ]
      : []),
    // No words or photos of their own: each banner shows its product's photo, name and price of the day.
    ...(promos.length > 0
      ? [{ kind: 'PROMO_BANNERS', title: 'Cosy days, busy paws', items: promos.map((slug) => ({ link: productLink(slug) })) } satisfies Draft]
      : []),
    { kind: 'PET_PODS', title: 'Pet pods', subtitle: 'Small meetups for pets and their people, booked on Duncit.' },
  ];
}

/**
 * Lays the home page out for the store's new design, once per store. The old
 * bands are switched off, not deleted, so Sections can bring any of them back;
 * a flash sale stays on, under the new bands. The logo becomes the wordmark and
 * the grooming club's pods are picked when no club was. The pictures are the
 * storefront's own files, read from this environment's store address.
 *
 * Claimed on the settings document before anything is written, so two servers
 * booting together lay it out once; a failure gives the claim back.
 */
export async function migrateHomeDesign() {
  const claimed = await StoreSettingsModel.findOneAndUpdate(
    { singleton_key: 'store', home_design: { $not: { $gte: DESIGN } } },
    { $set: { home_design: DESIGN } }
  ).lean();
  if (!claimed) return { sections_added: 0 };
  try {
    const { ecommUrl } = await getUrlConfigs();
    const art = (file: string) => `${ecommUrl}/store-art/${file}`;
    const sections = await designSections(art);
    const club = claimed.pet_pod_clubs?.length ? null : await ClubModel.exists({ club_id: GROOMING_CLUB });
    const old = { page: { $in: ['HOME', null] } };
    await StoreHomeSectionModel.updateMany(old, { $inc: { sort_order: sections.length } });
    await StoreHomeSectionModel.updateMany({ ...old, kind: { $ne: 'FLASH_SALE' } }, { $set: { is_active: false } });
    await StoreHomeSectionModel.create(sections.map((section, index) => ({ ...section, page: 'HOME', sort_order: index, is_active: true })));
    await StoreSettingsModel.updateOne(
      { singleton_key: 'store' },
      { $set: { logo_url: art('duncit-wordmark.svg'), ...(club ? { pet_pod_clubs: [GROOMING_CLUB] } : {}) } }
    );
    return { sections_added: sections.length };
  } catch (error) {
    await StoreSettingsModel.updateOne({ singleton_key: 'store' }, { $set: { home_design: claimed.home_design ?? 0 } });
    throw error;
  }
}
