import { getUrlConfigs } from '@config/url-configs';
import { ClubModel } from '@modules/clubs/club/club.model';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { dressPicks, dressShelf } from './store.homeDesign.art';
import { seedBlog } from './store.homeDesign.blog';
import { seedSampleFeedback } from './store.homeDesign.feedback';
import { withoutPhone } from './store.homeDesign.contact';
import { seedBreeds } from './store.homeDesign.breeds';
import { seedCombos } from './store.homeDesign.combos';
import { aboutSections, designSections, type ArtUrl } from './store.homeDesign.layout';
import { StoreHomeSectionModel } from './storeMerch.model';
import { StoreSettingsModel, type IStoreSettings } from './storeSettings.model';
import { StoreCategoryModel } from './storeTaxonomy.model';

/** 1: cream and ink. 2: Duncit's own cut-out art. 3: combos and breeds, the story on the About page. 4: the approved cream and red home, band for band. A later redesign takes the next number. */
const DESIGN = 4;
/** The design that brought the shelf's pictures, the blog, breeds, combos and the About page: a store already past it keeps what it has done with them since. */
const CONTENT_DESIGN = 3;
/** The first design that took the phone number off the store: an operator who has set one since keeps it. */
const PHONE_GONE = 2;

const GROOMING_CLUB = 'pawfect-grooming-club';

/** The design's header menu; an aisle is listed only while the store has it. */
const MENU = [
  { label: 'Dog food', link: '/c/pet-food', aisle: 'pet-food' },
  { label: 'Cat food', link: '/c/cat-foods', aisle: 'cat-foods' },
  { label: 'Accessories', link: '/c/dogs-accessories', aisle: 'dogs-accessories' },
  { label: 'Deals', link: '/deals', aisle: '' },
  { label: 'Explore', link: '/breeds', aisle: '' },
  { label: 'Help', link: '/contact', aisle: '' },
];

type Claimed = Omit<IStoreSettings, 'home_design'> & { home_design?: number };

/** The header menu and the line over it, each only where an operator has not written their own. */
async function headerOf(settings: Claimed, currency: string) {
  const aisles = await StoreCategoryModel.find({ slug: { $in: MENU.map((entry) => entry.aisle) } }).select('slug').lean();
  const has = new Set(['', ...aisles.map((aisle) => aisle.slug)]);
  const line = [
    ...(settings.free_shipping_above > 0 ? [`Free delivery on orders ${currency}${settings.free_shipping_above}+`] : []),
    ...(settings.returns_enabled ? [`${settings.return_window_days}-day returns`] : []),
  ].join(' · ');
  const said = (settings.announcement_text ?? '').toLowerCase();
  const unwritten = said === '' || said === (settings.tagline ?? '').toLowerCase();
  return {
    ...(settings.nav_links?.length ? {} : { nav_links: MENU.filter((entry) => has.has(entry.aisle)).map(({ label, link }) => ({ label, link })) }),
    ...(line && unwritten ? { announcement_enabled: true, announcement_text: line } : {}),
  };
}

/** What a store gets the first time it is laid out, and never again: pictures, posts, breeds, combos and the About page. */
async function furnish(art: ArtUrl, claimed: Claimed) {
  await dressShelf(art);
  await seedBlog(art);
  await seedSampleFeedback();
  await seedBreeds(art);
  await seedCombos();
  const club = claimed.pet_pod_clubs?.length ? null : await ClubModel.exists({ club_id: GROOMING_CLUB });
  if (!(await StoreHomeSectionModel.exists({ page: 'ABOUT' }))) {
    await StoreHomeSectionModel.create(aboutSections(art).map((section, index) => ({ ...section, page: 'ABOUT', sort_order: index, is_active: true })));
  }
  const first = (claimed.home_design ?? 0) < PHONE_GONE;
  await StoreSettingsModel.updateOne(
    { singleton_key: 'store' },
    { $set: { logo_url: art('duncit-wordmark.svg'), ...(first ? withoutPhone(claimed) : {}), ...(club ? { pet_pod_clubs: [GROOMING_CLUB] } : {}) } }
  );
}

/**
 * Lays the home page out as the approved design, once per store. The old bands
 * are switched off, not deleted, so Sections can bring any of them back; a
 * flash sale stays on, under the new bands. A store that was never laid out is
 * furnished first. The pictures are the storefront's own files, read from this
 * environment's store address, so staging and production look alike.
 *
 * Claimed on the settings document before anything is written, so two servers
 * booting together lay it out once; a failure gives the claim back.
 */
export async function migrateHomeDesign() {
  const claimed = await StoreSettingsModel.findOneAndUpdate(
    { singleton_key: 'store', home_design: { $not: { $gte: DESIGN } } },
    { $set: { home_design: DESIGN } }
  ).lean<Claimed>();
  if (!claimed) return { sections_added: 0 };
  try {
    const { ecommUrl } = await getUrlConfigs();
    const art = (file: string) => `${ecommUrl}/store-art/${file}`;
    if ((claimed.home_design ?? 0) < CONTENT_DESIGN) await furnish(art, claimed);
    await dressPicks(art);
    const { currency_symbol } = await getFinanceSettings();
    const sections = await designSections(art, claimed, currency_symbol);
    const old = { page: { $in: ['HOME', null] } };
    await StoreHomeSectionModel.updateMany(old, { $inc: { sort_order: sections.length } });
    await StoreHomeSectionModel.updateMany({ ...old, kind: { $ne: 'FLASH_SALE' } }, { $set: { is_active: false } });
    await StoreHomeSectionModel.create(sections.map((section, index) => ({ ...section, page: 'HOME', sort_order: index, is_active: true })));
    await StoreSettingsModel.updateOne({ singleton_key: 'store' }, { $set: await headerOf(claimed, currency_symbol) });
    return { sections_added: sections.length };
  } catch (error) {
    await StoreSettingsModel.updateOne({ singleton_key: 'store' }, { $set: { home_design: claimed.home_design ?? 0 } });
    throw error;
  }
}
