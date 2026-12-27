import { getUrlConfigs } from '@config/url-configs';
import { ClubModel } from '@modules/clubs/club/club.model';
import { dressShelf } from './store.homeDesign.art';
import { seedBlog } from './store.homeDesign.blog';
import { seedSampleFeedback } from './store.homeDesign.feedback';
import { withoutPhone } from './store.homeDesign.contact';
import { designSections } from './store.homeDesign.layout';
import { StoreHomeSectionModel } from './storeMerch.model';
import { StoreSettingsModel } from './storeSettings.model';

/** 1: cream and ink. 2: Duncit's own cut-out art, more bands, one look on the shelf. A later redesign takes the next number. */
const DESIGN = 2;

const GROOMING_CLUB = 'pawfect-grooming-club';

/**
 * Lays the home page out for the store's new design, once per store. The old
 * bands are switched off, not deleted, so Sections can bring any of them back;
 * a flash sale stays on, under the new bands. The logo becomes the wordmark, the
 * phone number is taken off the store (it is reached by email and tickets),
 * the shelf gets the design's pictures, the blog its first posts (and, off
 * production, a few reviews marked as samples), and the
 * grooming club's pods are picked when no club was. The pictures are the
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
    const sections = await designSections(art, claimed);
    await dressShelf(art);
    await seedBlog(art);
    await seedSampleFeedback();
    const club = claimed.pet_pod_clubs?.length ? null : await ClubModel.exists({ club_id: GROOMING_CLUB });
    const old = { page: { $in: ['HOME', null] } };
    await StoreHomeSectionModel.updateMany(old, { $inc: { sort_order: sections.length } });
    await StoreHomeSectionModel.updateMany({ ...old, kind: { $ne: 'FLASH_SALE' } }, { $set: { is_active: false } });
    await StoreHomeSectionModel.create(sections.map((section, index) => ({ ...section, page: 'HOME', sort_order: index, is_active: true })));
    await StoreSettingsModel.updateOne(
      { singleton_key: 'store' },
      { $set: { logo_url: art('duncit-wordmark.svg'), ...withoutPhone(claimed), ...(club ? { pet_pod_clubs: [GROOMING_CLUB] } : {}) } }
    );
    return { sections_added: sections.length };
  } catch (error) {
    await StoreSettingsModel.updateOne({ singleton_key: 'store' }, { $set: { home_design: claimed.home_design ?? 0 } });
    throw error;
  }
}
