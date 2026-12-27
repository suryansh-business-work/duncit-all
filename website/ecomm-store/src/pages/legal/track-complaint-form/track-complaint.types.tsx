import { z } from 'zod';

import { emailRule, requiredRule } from '../../../lib/validation';

type Translate = (key: string) => string;

/** A complaint is found by its number and the email it was raised with. */
export const makeTrackComplaintSchema = (t: Translate) =>
  z.object({
    number: requiredRule(t, 'ecommStore.complaint.numberRequired', 40),
    email: emailRule(t),
  });

export type TrackComplaintValues = z.infer<ReturnType<typeof makeTrackComplaintSchema>>;
