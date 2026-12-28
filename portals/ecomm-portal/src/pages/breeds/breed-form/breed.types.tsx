import { z } from 'zod';
import { makeRules } from '../../../lib/rules';
import type { Translate } from '../../../lib/translate';
import type { NamedBreed, StoreBreed } from '../../../queries/breeds';

export const BREED_PET_KEYS: Record<StoreBreed['pet'], string> = { DOG: 'ecommPortal.breeds.dog', CAT: 'ecommPortal.breeds.cat' };

/** Mirrors the server's `StoreBreedInput`. Votes are never part of it. */
export const makeBreedSchema = (t: Translate) => {
  const r = makeRules(t);
  return z.object({ name: r.requiredText(60), pet: z.enum(['DOG', 'CAT']), image_url: r.httpsUrl(), is_active: z.boolean() });
};

export type BreedValues = z.infer<ReturnType<typeof makeBreedSchema>>;

/** The form's opening values; `start` is a name a shopper typed, about to be listed. */
export const toBreedValues = (breed: StoreBreed | null, start?: NamedBreed | null): BreedValues => ({
  name: breed?.name ?? start?.name ?? '',
  pet: breed?.pet ?? start?.pet ?? 'DOG',
  image_url: breed?.image_url ?? '',
  is_active: breed?.is_active ?? true,
});
