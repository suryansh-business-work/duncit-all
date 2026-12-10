import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  EXTERNAL_QUESTION_TYPES,
  EXTERNAL_SURVEY_AUDIENCES,
  EXTERNAL_SURVEY_LIMITS as L,
  EXTERNAL_SURVEY_MODES,
  OPTION_TYPES,
  type ExternalQuestionType,
} from './externalSurvey.constants';

/**
 * An external survey as the Onboarding portal's builder (and an MCP client)
 * sends it. The same rules the builder's Zod schema shows field by field: a
 * title, an audience and a mode; choice questions carry two or more distinct
 * options; image choices carry a picture per option; links are http(s).
 *
 * A draft may have no questions yet. Publishing asks for at least one question
 * a person can answer — that is checked where the status changes.
 */

const shortId = () => randomUUID().replaceAll('-', '').slice(0, 12);

const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
};

/** A blank string reads as "no link" rather than a bad one. */
const optionalUrl = (label: string) =>
  z
    .string()
    .trim()
    .max(L.url, `${label} must be at most ${L.url} characters`)
    .nullish()
    .transform((value) => value || null)
    .refine((value) => value === null || isHttpUrl(value), `${label} must be a web address starting with http:// or https://`);

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters`)
    .nullish()
    .transform((value) => value || null);

const optionSchema = z.object({
  oid: z.string().trim().max(40).nullish(),
  label: z.string().trim().min(1, 'Every option needs a label').max(L.optionLabel, `An option must be at most ${L.optionLabel} characters`),
  image_url: optionalUrl('Option image'),
});

const questionSchema = z
  .object({
    qid: z.string().trim().max(40).nullish(),
    type: z.enum(EXTERNAL_QUESTION_TYPES, { message: 'Pick a question type' }),
    title: z.string().trim().min(1, 'Every question needs a title').max(L.questionTitle, `A question title must be at most ${L.questionTitle} characters`),
    description: optionalText(L.questionDescription, 'A question description'),
    required: z.boolean().nullish().transform((value) => value ?? false),
    image_url: optionalUrl('Question image'),
    placeholder: optionalText(L.placeholder, 'A placeholder'),
    options: z
      .array(optionSchema)
      .max(L.options, `A question can have at most ${L.options} options`)
      .nullish()
      .transform((value) => value ?? []),
    min_value: z.number().finite().nullish(),
    max_value: z.number().finite().nullish(),
    scale_max: z.number().int().min(L.ratingMin, `A rating goes up to at least ${L.ratingMin}`).max(L.ratingMax, `A rating goes up to at most ${L.ratingMax}`).nullish(),
  })
  .superRefine((q, ctx) => {
    const type = q.type as ExternalQuestionType;
    const { options } = q;
    if (OPTION_TYPES.has(type)) {
      if (options.length < 2) ctx.addIssue({ code: 'custom', message: `“${q.title}” needs at least two options` });
      const labels = options.map((o) => o.label.toLowerCase());
      if (new Set(labels).size !== labels.length) ctx.addIssue({ code: 'custom', message: `“${q.title}” has the same option twice` });
      if (type === 'IMAGE_CHOICE' && options.some((o) => !o.image_url)) {
        ctx.addIssue({ code: 'custom', message: `Every option of “${q.title}” needs a picture` });
      }
    }
    if (type === 'NUMBER' && q.min_value != null && q.max_value != null && q.min_value > q.max_value) {
      ctx.addIssue({ code: 'custom', message: `“${q.title}”: the smallest number is bigger than the largest` });
    }
  })
  .transform((q) => {
    const type = q.type as ExternalQuestionType;
    return {
      qid: q.qid || shortId(),
      type,
      title: q.title,
      description: q.description,
      // A section is a heading between pages; there is nothing to answer.
      required: type === 'SECTION' ? false : q.required,
      image_url: q.image_url,
      placeholder: q.placeholder,
      options: OPTION_TYPES.has(type) ? q.options.map((o) => ({ oid: o.oid || shortId(), label: o.label, image_url: o.image_url })) : [],
      min_value: type === 'NUMBER' ? (q.min_value ?? null) : null,
      max_value: type === 'NUMBER' ? (q.max_value ?? null) : null,
      scale_max: type === 'RATING' ? (q.scale_max ?? 5) : null,
    };
  });

export const externalSurveyInputSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(L.title, `Title must be at most ${L.title} characters`),
    description: z
      .string()
      .trim()
      .max(L.description, `Description must be at most ${L.description} characters`)
      .nullish()
      .transform((value) => value ?? ''),
    audience: z.enum(EXTERNAL_SURVEY_AUDIENCES, { message: 'Pick who this survey is for' }),
    mode: z.enum(EXTERNAL_SURVEY_MODES, { message: 'Pick how people take this survey' }),
    cover_image_url: optionalUrl('Cover image'),
    questions: z.array(questionSchema).max(L.questions, `A survey can have at most ${L.questions} questions`),
    thank_you_title: z
      .string()
      .trim()
      .max(L.thankYouTitle, `Thank-you title must be at most ${L.thankYouTitle} characters`)
      .nullish()
      .transform((value) => value ?? ''),
    thank_you_message: z
      .string()
      .trim()
      .max(L.thankYouMessage, `Thank-you message must be at most ${L.thankYouMessage} characters`)
      .nullish()
      .transform((value) => value ?? ''),
    cta_label: optionalText(L.ctaLabel, 'Button label'),
    cta_url: optionalUrl('Button link'),
    show_progress: z.boolean().nullish().transform((value) => value ?? true),
    close_at: z
      .string()
      .nullish()
      .transform((value) => (value ? new Date(value) : null))
      .refine((value) => value === null || !Number.isNaN(value.getTime()), 'Closing date is not a valid date'),
    response_limit: z
      .number()
      .int('Response limit must be a whole number')
      .min(1, 'Response limit must be at least 1')
      .max(L.responseLimit, `Response limit must be at most ${L.responseLimit}`)
      .nullish()
      .transform((value) => value ?? null),
  })
  .superRefine((input, ctx) => {
    const ids = input.questions.map((q) => q.qid);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: 'Two questions share one id' });
    if (Boolean(input.cta_label) !== Boolean(input.cta_url)) {
      ctx.addIssue({ code: 'custom', message: 'A button needs both a label and a link' });
    }
  });

export type ExternalSurveyInput = z.infer<typeof externalSurveyInputSchema>;

/** What a visitor's browser reports about where the link was opened from. */
export const trackingInputSchema = z
  .object({
    utm_source: optionalText(L.trackingValue, 'utm_source'),
    utm_medium: optionalText(L.trackingValue, 'utm_medium'),
    utm_campaign: optionalText(L.trackingValue, 'utm_campaign'),
    utm_content: optionalText(L.trackingValue, 'utm_content'),
    referrer: optionalText(L.url, 'referrer'),
    // Upper-cased first: the first duncit.com survey page sent `desktop`, and a copy of it may still be open or cached.
    device: z
      .preprocess((value) => (typeof value === 'string' ? value.toUpperCase() : value), z.enum(['MOBILE', 'TABLET', 'DESKTOP']).nullish())
      .transform((value) => value ?? null),
    locale: optionalText(20, 'locale'),
  })
  .nullish()
  .transform((value) => value ?? {});
