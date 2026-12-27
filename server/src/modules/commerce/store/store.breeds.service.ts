import type { GraphQLContext } from '@context';
import { requireAuth } from '@middleware/rbac';
import { badInput, notFound, resolveOwner, scalarText, slugify, toObjectId, toObjectIds } from './store.shared';
import { STORE_BREED_PETS, StoreBreedModel, StoreBreedVoteModel, StoreNamedBreedModel, type IStoreBreed, type StoreBreedPet } from './storeBreed.model';

type Doc = Record<string, unknown>;

const ORDER = { sort_order: 1, _id: 1 } as const;
const MAX_LISTED = 300;
const MAX_NAME = 60;
/** Enough for any real home; stops one account from filling the operator's list. */
const MAX_NAMED_EACH = 20;
const MAX_NAMED_SHOWN = 200;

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

/** The breeds this shopper has said they have; none until they sign in. */
export async function myBreedVotes(ctx: GraphQLContext) {
  if (!ctx.user) return [];
  const { owner_key } = resolveOwner(ctx);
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
 * nothing, so a double tap or a retried request never counts twice. Only a
 * signed-in shopper counts: one person, one vote for a breed.
 */
export async function voteBreed(ctx: GraphQLContext, breedId: string, voted: boolean) {
  requireAuth(ctx);
  const { owner_key } = resolveOwner(ctx);
  const breed = await StoreBreedModel.findOne({ _id: toObjectId(breedId), is_active: true }).lean<IStoreBreed>();
  if (!breed) return notFound('That breed is not on the list any more');
  const changed = voted ? await addVote(breed._id, owner_key) : (await StoreBreedVoteModel.deleteOne({ breed_id: breed._id, owner_key })).deletedCount > 0;
  if (!changed) return breedOut(breed);
  const now = await StoreBreedModel.findByIdAndUpdate(breed._id, { $inc: { votes: voted ? 1 : -1 } }, { new: true, timestamps: false }).lean<IStoreBreed>();
  return breedOut(now ?? breed);
}

/** A breed's name as typed, tidied, with the key two spellings of it share. */
function breedName(value: unknown) {
  const name = scalarText(value).replaceAll(/\s+/g, ' ').trim();
  if (!name) badInput('Give the breed a name');
  if (name.length > MAX_NAME) badInput(`name is too long: ${MAX_NAME} characters at most`);
  const slug = slugify(name);
  if (!slug) badInput('Use letters in the name');
  return { name, slug };
}

const petOf = (value: unknown): StoreBreedPet => STORE_BREED_PETS.find((p) => p === value) ?? 'DOG';

/** "Other": a breed that is not on the list, kept for the operator to add. One that is on it gets the vote instead. */
export async function nameBreed(ctx: GraphQLContext, typed: string, typedPet: StoreBreedPet) {
  requireAuth(ctx);
  const { owner_key } = resolveOwner(ctx);
  const { name, slug } = breedName(typed);
  const pet = petOf(typedPet);
  const listed = await StoreBreedModel.findOne({ slug, is_active: true }).select('_id').lean();
  if (listed) return { name, breed: await voteBreed(ctx, String(listed._id), true) };
  const key = { slug, pet, owner_key };
  if (!(await StoreNamedBreedModel.exists(key)) && (await StoreNamedBreedModel.countDocuments({ owner_key })) >= MAX_NAMED_EACH) badInput('You have named enough breeds for now. Thank you!');
  await StoreNamedBreedModel.updateOne(key, { $setOnInsert: { name } }, { upsert: true });
  return { name, breed: null };
}

/** The operator listed a breed people had typed: each of them now has a vote for it. */
async function countNamed(breed: IStoreBreed) {
  const key = { slug: breed.slug, pet: breed.pet };
  const named = await StoreNamedBreedModel.find(key).select('owner_key').lean();
  if (named.length === 0) return breed;
  const added = await Promise.all(named.map(({ owner_key }) => addVote(breed._id, owner_key)));
  await StoreNamedBreedModel.deleteMany({ _id: { $in: named.map((n) => n._id) } });
  const votes = added.filter(Boolean).length;
  return StoreBreedModel.findByIdAndUpdate(breed._id, { $inc: { votes } }, { new: true, timestamps: false }).lean<IStoreBreed>();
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
    const { name, slug } = breedName(input.name);
    const image_url = scalarText(input.image_url).trim();
    if (!image_url.startsWith('https://')) badInput('Add a photo of the breed');
    const _id = toObjectId(id);
    if (await StoreBreedModel.exists({ slug, _id: { $ne: _id } })) badInput(`${name} is already on the list`);
    const fields = { name, slug, pet: petOf(input.pet), image_url, is_active: input.is_active !== false };
    const saved = id
      ? await StoreBreedModel.findByIdAndUpdate(_id, { $set: fields }, { new: true, runValidators: true }).lean<IStoreBreed>()
      : (await StoreBreedModel.create({ ...fields, sort_order: await StoreBreedModel.countDocuments() })).toObject<IStoreBreed>();
    if (!saved) return notFound('That breed no longer exists');
    return breedOut((await countNamed(saved)) ?? saved);
  },

  /** What shoppers typed under "Other", most asked for first. Never who typed it. */
  async named() {
    const rows = await StoreNamedBreedModel.aggregate<{ _id: { slug: string; pet: StoreBreedPet }; name: string; count: number }>([
      { $sort: { created_at: 1 } },
      { $group: { _id: { slug: '$slug', pet: '$pet' }, name: { $first: '$name' }, count: { $sum: 1 } } },
      { $sort: { count: -1, name: 1 } },
      { $limit: MAX_NAMED_SHOWN },
    ]);
    return rows.map((row) => ({ name: row.name, pet: row._id.pet, count: row.count }));
  },

  /** Drop a name that is no breed. */
  async dismissNamed(name: string, pet: StoreBreedPet) {
    await StoreNamedBreedModel.deleteMany({ slug: breedName(name).slug, pet: petOf(pet) });
    return true;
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
