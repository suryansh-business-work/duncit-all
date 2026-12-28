import { getUrlConfigs } from '@config/url-configs';
import { addMissingBreeds } from './store.homeDesign.breeds';
import { seedCombos } from './store.homeDesign.combos';
import { seedFacets, seedPetFacets } from './store.homeDesign.facets';
import { redrawHero } from './store.homeDesign.hero';
import type { ArtUrl } from './store.homeDesign.layout';
import { StoreSettingsModel } from './storeSettings.model';

/** In order; a later batch goes at the end. */
const BATCHES: ((art: ArtUrl) => Promise<void>)[] = [
  // 1: many more breeds, three more example combos, and filters for the shelf.
  async (art) => {
    await addMissingBreeds(art);
    await seedCombos();
    await seedFacets();
  },
  // 2: the hero's own slides, redrawn.
  redrawHero,
  // 3: filters by breed, breed size and life stage, and by the sizes products come in.
  seedPetFacets,
];
const CONTENT = BATCHES.length;

/**
 * Adds each batch of content to a store that is already laid out, once. What
 * an operator made or changed there stays, and what they delete later stays
 * deleted. Claimed on the settings document first, so two servers booting
 * together add a batch once; a failure gives the claim back.
 */
export async function migrateStoreContent() {
  const claimed = await StoreSettingsModel.findOneAndUpdate({ singleton_key: 'store', content_batch: { $not: { $gte: CONTENT } } }, { $set: { content_batch: CONTENT } }).lean();
  if (!claimed) return { batch_added: 0 };
  let done = claimed.content_batch ?? 0;
  try {
    const { ecommUrl } = await getUrlConfigs();
    for (const batch of BATCHES.slice(done)) {
      await batch((file) => `${ecommUrl}/store-art/${file}`);
      done += 1;
    }
    return { batch_added: CONTENT };
  } catch (error) {
    await StoreSettingsModel.updateOne({ singleton_key: 'store' }, { $set: { content_batch: done } });
    throw error;
  }
}
