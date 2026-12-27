import { STORE_BREED_PETS, StoreBreedModel } from './storeBreed.model';
import { storeCatalogService } from './store.catalog.service';
import { PET_SLUGS, type ResolvedFacet } from './store.facets';
import type { IStorePetType } from './storeTaxonomy.model';

/** How many breeds a pet's menu pictures; the Breeds page has them all. */
const BREEDS = 8;

/**
 * What a pet's menu offers beside its aisles: the filters that lead to some
 * product of that pet, and its first breeds by picture. Colours and sizes are
 * left to the shelf, where a product is already in mind.
 */
export async function petMenu(pet: Pick<IStorePetType, '_id' | 'slug'>, facets: readonly ResolvedFacet[]) {
  const kind = STORE_BREED_PETS.find((k) => PET_SLUGS[k] === pet.slug);
  const breedFacet = facets.find((f) => f.source === 'BREEDS');
  const listed = new Set(facets.filter((f) => f.source === 'OPTIONS').map((f) => f.slug));
  const [shelf, breeds] = await Promise.all([
    storeCatalogService.search({ pet_type: pet.slug, page_size: 1 }),
    kind && breedFacet ? StoreBreedModel.find({ is_active: true, pet: kind, image_url: { $ne: '' } }).sort({ sort_order: 1, _id: 1 }).limit(BREEDS).lean() : [],
  ]);
  return {
    pet_type_id: String(pet._id),
    groups: shelf.facets.filter((f) => listed.has(f.slug)).map((f) => ({ name: f.name, facet: f.slug, options: f.options })),
    breed_facet: breedFacet?.slug ?? '',
    breeds: breeds.map((b) => ({ id: String(b._id), name: b.name, slug: b.slug, image_url: b.image_url })),
  };
}
