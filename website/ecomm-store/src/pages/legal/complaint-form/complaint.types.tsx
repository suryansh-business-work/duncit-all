import { z } from 'zod';

import { emailRule, optionalRule, phoneRule, requiredRule } from '../../../lib/validation';
import { COMPLAINT_CATEGORIES } from '../complaintLabels';

type Translate = (key: string) => string;

/** A store complaint. Guests also answer the human check. */
export const makeComplaintSchema = (t: Translate, needsCaptcha: boolean) =>
  z.object({
    category: z.enum(COMPLAINT_CATEGORIES),
    orderNo: optionalRule(t, 60),
    name: requiredRule(t, 'ecommStore.validation.nameRequired', 120),
    email: emailRule(t),
    phone: phoneRule(t),
    subject: requiredRule(t, 'ecommStore.contact.subjectRequired', 200),
    description: requiredRule(t, 'ecommStore.contact.messageRequired', 5000),
    captcha: needsCaptcha ? requiredRule(t, 'ecommStore.newsletter.captchaRequired', 12) : z.string(),
  });

export type ComplaintValues = z.infer<ReturnType<typeof makeComplaintSchema>>;
