import { getUrlConfigs } from '@config/url-configs';
import { addMissingBreeds } from './store.homeDesign.breeds';
import { seedCombos } from './store.homeDesign.combos';
import { seedFacets } from './store.homeDesign.facets';
import { StoreSettingsModel } from './storeSettings.model';

/** 1: many more breeds, three more example combos, and filters for the shelf. A later batch takes the next number. */
const CONTENT = 1;

/**
 * Adds a batch of content to a store that is already laid out, once. Nothing
 * there is changed or removed, so what an operator deletes later stays deleted.
 * Claimed on the settings document first, so two servers booting together add
 * it once; a failure gives the claim back.
 */
export async function migrateStoreContent() {
  const claimed = await StoreSettingsModel.findOneAndUpdate({ singleton_key: 'store', content_batch: { $not: { $gte: CONTENT } } }, { $set: { content_batch: CONTENT } }).lean();
  if (!claimed) return { batch_added: 0 };
  try {
    const { ecommUrl } = await getUrlConfigs();
    await addMissingBreeds((file) => `${ecommUrl}/store-art/${file}`);
    await seedCombos();
    await seedFacets();
    return { batch_added: CONTENT };
  } catch (error) {
    await StoreSettingsModel.updateOne({ singleton_key: 'store' }, { $set: { content_batch: claimed.content_batch ?? 0 } });
    throw error;
  }
}
