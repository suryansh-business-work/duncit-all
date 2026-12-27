import type { GraphQLContext } from '@context';
import { badInput, notFound, resolveOwner, scalarText, slugify, toObjectId, toObjectIds } from './store.shared';
import { STORE_BREED_PETS, StoreBreedModel, StoreBreedVoteModel, type IStoreBreed } from './storeBreed.model';

type Doc = Record<string, unknown>;

const ORDER = { sort_order: 1, _id: 1 } as const;
const MAX_LISTED = 120;

const breedOut = (b: IStoreBreed) => ({
  id: String(b._id),
  name: b.name,
  slug: b.slug,
  pet: b.pet,
  image_url: b.image_url,
  votes: b.votes,
  is_active: b.is_active,
  sort_order: b.sort_order,
});

/** The breeds shoppers can pick from, in the operator's order. */
export async function storeBreeds(limit = MAX_LISTED) {
  const rows = await StoreBreedModel.find({ is_active: true }).sort(ORDER).limit(limit).lean<IStoreBreed[]>();
  return rows.map(breedOut);
}

/** The breeds this shopper has said they have. */
export async function myBreedVotes(ctx: GraphQLContext, token?: string | null) {
  const { owner_key } = resolveOwner(ctx, token);
  const votes = await StoreBreedVoteModel.find({ owner_key }).select('breed_id').lean();
  return votes.map((v) => String(v.breed_id));
}

const DUPLICATE = 11000;

/** True when this added the vote; false when the shopper already had it. */
async function addVote(breed_id: IStoreBreed['_id'], owner_key: string) {
  try {
    await StoreBreedVoteModel.create({ breed_id, owner_key });
    return true;
  } catch (error) {
    if ((error as { code?: number }).code === DUPLICATE) return false;
    throw error;
  }
}

/**
 * Say "I have this one", or take it back. Setting what already stands changes
 * nothing, so a double tap or a retried request never counts twice.
 */
export async function voteBreed(ctx: GraphQLContext, token: string | null | undefined, breedId: string, voted: boolean) {
  const { owner_key } = resolveOwner(ctx, token);
  const breed = await StoreBreedModel.findOne({ _id: toObjectId(breedId), is_active: true }).lean<IStoreBreed>();
  if (!breed) return notFound('That breed is not on the list any more');
  const changed = voted ? await addVote(breed._id, owner_key) : (await StoreBreedVoteModel.deleteOne({ breed_id: breed._id, owner_key })).deletedCount > 0;
  if (!changed) return breedOut(breed);
  const now = await StoreBreedModel.findByIdAndUpdate(breed._id, { $inc: { votes: voted ? 1 : -1 } }, { new: true, timestamps: false }).lean<IStoreBreed>();
  return breedOut(now ?? breed);
}

/** Signing in: the guest's votes become the account's, and one both had counts once. */
export async function mergeBreedVotes(guestKey: string, ownerKey: string) {
  const guest = await StoreBreedVoteModel.find({ owner_key: guestKey }).select('breed_id').lean();
  for (const vote of guest) {
    const added = await addVote(vote.breed_id, ownerKey);
    const { deletedCount } = await StoreBreedVoteModel.deleteOne({ _id: vote._id });
    if (!added && deletedCount > 0) await StoreBreedModel.updateOne({ _id: vote.breed_id, votes: { $gt: 0 } }, { $inc: { votes: -1 } }, { timestamps: false });
  }
}

export const storeAdminBreedsService = {
  async list() {
    return (await StoreBreedModel.find({}).sort(ORDER).lean<IStoreBreed[]>()).map(breedOut);
  },

  /** Create (no id) or save a breed. Its votes are the shoppers' and are never written here. */
  async save(id: string | null | undefined, input: Doc) {
    const name = scalarText(input.name).trim();
    if (!name) badInput('Give the breed a name');
    if (name.length > 60) badInput('name is too long: 60 characters at most');
    const image_url = scalarText(input.image_url).trim();
    if (!image_url.startsWith('https://')) badInput('Add a photo of the breed');
    const _id = toObjectId(id);
    const slug = slugify(name);
    if (!slug) badInput('Use letters in the name');
    if (await StoreBreedModel.exists({ slug, _id: { $ne: _id } })) badInput(`${name} is already on the list`);
    const pet = STORE_BREED_PETS.find((p) => p === input.pet) ?? 'DOG';
    const fields = { name, slug, pet, image_url, is_active: input.is_active !== false };
    if (!id) return breedOut((await StoreBreedModel.create({ ...fields, sort_order: await StoreBreedModel.countDocuments() })).toObject());
    const saved = await StoreBreedModel.findByIdAndUpdate(_id, { $set: fields }, { new: true, runValidators: true }).lean<IStoreBreed>();
    return saved ? breedOut(saved) : notFound('That breed no longer exists');
  },

  async remove(id: string) {
    const _id = toObjectId(id);
    await StoreBreedModel.deleteOne({ _id });
    await StoreBreedVoteModel.deleteMany({ breed_id: _id });
    return true;
  },

  async reorder(ids: string[]) {
    await Promise.all(toObjectIds(ids).map((_id, index) => StoreBreedModel.updateOne({ _id }, { $set: { sort_order: index } })));
    return true;
  },
};
