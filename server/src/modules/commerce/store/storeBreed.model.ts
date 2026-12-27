import { Schema, model, type Types } from 'mongoose';

export type StoreBreedPet = 'DOG' | 'CAT';
export const STORE_BREED_PETS: StoreBreedPet[] = ['DOG', 'CAT'];

/** A breed on the store's "Who's at home?" page, with how many shoppers have one. */
export interface IStoreBreed {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  pet: StoreBreedPet;
  image_url: string;
  /** Kept in step with StoreBreedVote; only a vote changes it, never the console. */
  votes: number;
  is_active: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

const breedSchema = new Schema<IStoreBreed>(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 80 },
    pet: { type: String, enum: STORE_BREED_PETS, default: 'DOG' },
    image_url: { type: String, default: '', trim: true, maxlength: 1000 },
    votes: { type: Number, default: 0, min: 0 },
    is_active: { type: Boolean, default: true },
    sort_order: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'store_breeds' }
);
breedSchema.index({ is_active: 1, sort_order: 1 });

export const StoreBreedModel = model<IStoreBreed>('StoreBreed', breedSchema);

/** One shopper (account, or a guest's browser) saying they have one breed. */
export interface IStoreBreedVote {
  breed_id: Types.ObjectId;
  owner_key: string;
  created_at: Date;
}

const breedVoteSchema = new Schema<IStoreBreedVote>(
  {
    breed_id: { type: Schema.Types.ObjectId, ref: 'StoreBreed', required: true },
    owner_key: { type: String, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, collection: 'store_breed_votes' }
);
// One vote for each breed from each shopper: the database refuses the second.
breedVoteSchema.index({ owner_key: 1, breed_id: 1 }, { unique: true });

export const StoreBreedVoteModel = model<IStoreBreedVote>('StoreBreedVote', breedVoteSchema);

/** A breed a shopper typed because it was not on the list. Listing it turns every one into a vote. */
export interface IStoreNamedBreed {
  _id: Types.ObjectId;
  owner_key: string;
  pet: StoreBreedPet;
  name: string;
  slug: string;
  created_at: Date;
}

const namedBreedSchema = new Schema<IStoreNamedBreed>(
  {
    owner_key: { type: String, required: true },
    pet: { type: String, enum: STORE_BREED_PETS, required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    slug: { type: String, required: true, maxlength: 80 },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false }, collection: 'store_named_breeds' }
);
// Typing the same breed again changes nothing.
namedBreedSchema.index({ slug: 1, pet: 1, owner_key: 1 }, { unique: true });

export const StoreNamedBreedModel = model<IStoreNamedBreed>('StoreNamedBreed', namedBreedSchema);
