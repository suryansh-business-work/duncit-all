import { z } from 'zod';
import { ONBOARDING_QUESTION_KINDS, ONBOARDING_QUESTION_LIMITS as LIMITS } from './onboardingQuestion.model';

/**
 * One onboarding question as the portal form (and an MCP client) sends it.
 * Same rules as the form's Zod schema: a question and an answer are required,
 * tags are short, trimmed and de-duplicated, and blank tags are dropped rather
 * than refused — a trailing comma is not a mistake worth a red field.
 */
export const onboardingQuestionInputSchema = z.object({
  kind: z.enum(ONBOARDING_QUESTION_KINDS, { message: 'Pick who this question is for' }),
  question: z
    .string()
    .trim()
    .min(1, 'Question is required')
    .max(LIMITS.question, `Question must be at most ${LIMITS.question} characters`),
  answer: z
    .string()
    .trim()
    .min(1, 'Answer is required')
    .max(LIMITS.answer, `Answer must be at most ${LIMITS.answer} characters`),
  tags: z
    .array(z.string().trim().max(LIMITS.tag, `A tag must be at most ${LIMITS.tag} characters`))
    .nullish()
    .transform((tags) => [...new Set((tags ?? []).filter(Boolean))])
    .refine((tags) => tags.length <= LIMITS.tags, `At most ${LIMITS.tags} tags`),
  is_active: z.boolean().nullish().transform((value) => value ?? true),
  sort_order: z
    .number()
    .int('Sort order must be a whole number')
    .min(0, 'Sort order cannot be negative')
    .nullish()
    .transform((value) => value ?? 0),
});

export type OnboardingQuestionInput = z.infer<typeof onboardingQuestionInputSchema>;
