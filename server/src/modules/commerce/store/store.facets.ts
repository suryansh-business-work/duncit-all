import { Types, type PipelineStage } from 'mongoose';
import { StoreBreedModel, type StoreBreedPet } from './storeBreed.model';
import { StoreFacetModel, StorePetTypeModel, type IStoreFacet, type StoreFacetSource } from './storeTaxonomy.model';

/**
 * The shopper's filters, resolved. A filter's options are what the operator
 * typed, the breeds on the Breeds page, or what the products' own versions come
 * in. A filter that "suits all when blank" also matches a product with nothing
 * chosen: a food for every breed is a food for a Labrador.
 */

export interface FacetOption {
  label: string;
  slug: string;
  /** The pets this option is for; empty = any. */
  pets: Types.ObjectId[];
}

export interface ResolvedFacet {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  source: StoreFacetSource;
  blank_suits_all: boolean;
  options: FacetOption[];
}

/** The pet page each kind of breed is filed under. */
export const PET_SLUGS: Readonly<Record<StoreBreedPet, string>> = { DOG: 'dogs', CAT: 'cats' };

async function breedOptions(): Promise<FacetOption[]> {
  const [breeds, pets] = await Promise.all([
    StoreBreedModel.find({ is_active: true }).sort({ sort_order: 1, _id: 1 }).select('name slug pet').lean(),
    StorePetTypeModel.find({ slug: { $in: Object.values(PET_SLUGS) } }).select('slug').lean(),
  ]);
  const petId = new Map(pets.map((p) => [p.slug, p._id as Types.ObjectId]));
  return breeds.map((b) => ({ label: b.name, slug: b.slug, pets: [petId.get(PET_SLUGS[b.pet])].filter((id) => id !== undefined) }));
}

/** Each filter with the options it offers now. */
export async function resolveFacets(rows: readonly Pick<IStoreFacet, '_id' | 'name' | 'slug' | 'source' | 'blank_suits_all' | 'pet_type_ids' | 'options'>[]): Promise<ResolvedFacet[]> {
  const breeds = rows.some((f) => f.source === 'BREEDS') ? await breedOptions() : [];
  return rows.map((f) => ({
    _id: f._id as Types.ObjectId,
    name: f.name,
    slug: f.slug,
    source: f.source ?? 'OPTIONS',
    blank_suits_all: f.blank_suits_all ?? false,
    options: f.source === 'BREEDS' ? breeds : f.options.map(({ label, slug }) => ({ label, slug, pets: f.pet_type_ids ?? [] })),
  }));
}

export async function activeFacets() {
  return resolveFacets(await StoreFacetModel.find({ is_active: true }).sort({ sort_order: 1, name: 1 }).lean<IStoreFacet[]>());
}

const VALUES = 'store.facet_values';
const PETS = 'store.pet_type_ids';

type Clause = Record<string, unknown>;

const unset = (facet: ResolvedFacet): Clause => ({ [`${VALUES}.facet_id`]: { $ne: facet._id } });

/** A product that carries one of the values, or has none and is for a pet they are for. */
export function facetClause(facet: ResolvedFacet, values: string[]): Clause {
  const carries = { [VALUES]: { $elemMatch: { facet_id: facet._id, values: { $in: values } } } };
  if (!facet.blank_suits_all) return carries;
  const chosen = facet.options.filter((o) => values.includes(o.slug));
  if (chosen.length === 0) return carries;
  const pets = chosen.some((o) => o.pets.length === 0) ? [] : chosen.flatMap((o) => o.pets);
  return { $or: [carries, pets.length > 0 ? { ...unset(facet), [PETS]: { $in: pets } } : unset(facet)] };
}

/** How many products carry each option of a filter. */
export const carriedCounts = (facet: ResolvedFacet): PipelineStage.FacetPipelineStage[] => [
  { $unwind: `$${VALUES}` },
  { $match: { [`${VALUES}.facet_id`]: facet._id } },
  { $unwind: `$${VALUES}.values` },
  { $group: { _id: `$${VALUES}.values`, count: { $sum: 1 } } },
];

/** How many products have nothing chosen for a filter, by the pets they are for. */
export const blankCounts = (facet: ResolvedFacet): PipelineStage.FacetPipelineStage[] => [{ $match: unset(facet) }, { $group: { _id: `$${PETS}`, count: { $sum: 1 } } }];

export interface CarriedRow {
  _id: string;
  count: number;
}
export interface BlankRow {
  _id: Types.ObjectId[] | null;
  count: number;
}

/** A filter's panel: the options some product answers to, and the chosen ones. */
export function facetPanel(facet: ResolvedFacet, carried: CarriedRow[], blank: BlankRow[], chosen: readonly string[]) {
  const counts = new Map(carried.map((r) => [r._id, r.count]));
  const suits = (option: FacetOption) => {
    const wanted = new Set(option.pets.map(String));
    return blank.filter((r) => wanted.size === 0 || (r._id ?? []).some((id) => wanted.has(String(id)))).reduce((sum, r) => sum + r.count, 0);
  };
  return {
    id: String(facet._id),
    name: facet.name,
    slug: facet.slug,
    options: facet.options
      .map((o) => ({ label: o.label, slug: o.slug, count: (counts.get(o.slug) ?? 0) + suits(o), selected: chosen.includes(o.slug) }))
      .filter((o) => o.count > 0 || o.selected),
  };
}
