import { z } from 'zod';

import { requiredRule } from '../../../lib/validation';

type Translate = (key: string) => string;

/** Mirrors the server's `storeNameBreed`: up to 60 characters. */
export const makeNameBreedSchema = (t: Translate) => z.object({ name: requiredRule(t, 'ecommStore.breeds.otherRequired', 60) });

export type NameBreedValues = z.infer<ReturnType<typeof makeNameBreedSchema>>;
