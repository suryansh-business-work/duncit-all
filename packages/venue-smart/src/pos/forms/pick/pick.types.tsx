import { z } from 'zod';

/** One choice from a short list (a table, a bill to merge in); an empty value is allowed only when "none" is a real answer. */
export const makePickSchema = (allowNone: boolean, requiredMessage: string) =>
  z.object({ value: z.string().refine((value) => allowNone || value !== '', requiredMessage) });

export type PickValues = z.infer<ReturnType<typeof makePickSchema>>;

export interface PickOption {
  value: string;
  label: string;
}
