import { z } from 'zod';
import { AUDIENCES, MODES, OPTION_TYPES, QUESTION_TYPES, type Translate } from '../labels';
import { SURVEY_LIMITS as L } from './external-survey.types';

const V = 'externalSurveys.builder.validation';

/** The same test the server's validator makes: an absolute http(s) address. */
export const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
};

const isNumberText = (value: string) => value.trim() === '' || Number.isFinite(Number(value));

/**
 * The server's rules (externalSurvey.validator.ts), worded from the active
 * catalogue and pinned to the field they are about, so the builder shows each
 * problem where it is rather than one sentence at the top.
 */
export const buildSurveySchema = (t: Translate) => {
  const tooLong = (max: number) => t(`${V}.tooLong`, { vars: { max } });
  const text = (max: number) => z.string().max(max, tooLong(max));

  const option = z.object({
    oid: z.string().nullable(),
    label: z.string().trim().min(1, t(`${V}.optionLabel`)).max(L.optionLabel, tooLong(L.optionLabel)),
    image_url: z.string().nullable(),
  });

  const question = z
    .object({
      qid: z.string().nullable(),
      type: z.enum(QUESTION_TYPES),
      title: z.string().trim().min(1, t(`${V}.questionTitle`)).max(L.questionTitle, tooLong(L.questionTitle)),
      description: text(L.questionDescription),
      required: z.boolean(),
      image_url: z.string().nullable(),
      placeholder: text(L.placeholder),
      options: z.array(option).max(L.options, t(`${V}.tooManyOptions`, { vars: { max: L.options } })),
      min_value: z.string().refine(isNumberText, t(`${V}.number`)),
      max_value: z.string().refine(isNumberText, t(`${V}.number`)),
      scale_max: z.string().refine((value) => {
        const n = Number(value);
        return Number.isInteger(n) && n >= L.ratingMin && n <= L.ratingMax;
      }, t(`${V}.ratingRange`, { vars: { min: L.ratingMin, max: L.ratingMax } })),
    })
    .superRefine((q, ctx) => {
      if (OPTION_TYPES.has(q.type)) {
        if (q.options.length < 2) ctx.addIssue({ code: 'custom', path: ['options'], message: t(`${V}.twoOptions`) });
        const labels = q.options.map((o) => o.label.trim().toLowerCase()).filter(Boolean);
        if (new Set(labels).size !== labels.length) ctx.addIssue({ code: 'custom', path: ['options'], message: t(`${V}.sameOption`) });
        q.options.forEach((o, index) => {
          if (q.type === 'IMAGE_CHOICE' && !o.image_url) ctx.addIssue({ code: 'custom', path: ['options', index, 'image_url'], message: t(`${V}.optionImage`) });
        });
      }
      const min = q.min_value.trim() === '' ? null : Number(q.min_value);
      const max = q.max_value.trim() === '' ? null : Number(q.max_value);
      if (q.type === 'NUMBER' && min !== null && max !== null && min > max) {
        ctx.addIssue({ code: 'custom', path: ['max_value'], message: t(`${V}.minAboveMax`) });
      }
    });

  return z
    .object({
      title: z.string().trim().min(1, t(`${V}.title`)).max(L.title, tooLong(L.title)),
      description: text(L.description),
      audience: z.enum(AUDIENCES),
      mode: z.enum(MODES),
      cover_image_url: z.string().nullable(),
      thank_you_title: text(L.thankYouTitle),
      thank_you_message: text(L.thankYouMessage),
      cta_label: text(L.ctaLabel),
      cta_url: z
        .string()
        .max(L.url, tooLong(L.url))
        .refine((value) => value.trim() === '' || isHttpUrl(value.trim()), t(`${V}.url`)),
      show_progress: z.boolean(),
      close_at: z.date().nullable(),
      response_limit: z.string().refine((value) => {
        if (value.trim() === '') return true;
        const n = Number(value);
        return Number.isInteger(n) && n >= 1 && n <= L.responseLimit;
      }, t(`${V}.responseLimit`, { vars: { max: L.responseLimit } })),
      questions: z.array(question).max(L.questions, t(`${V}.tooManyQuestions`, { vars: { max: L.questions } })),
    })
    .superRefine((values, ctx) => {
      const label = values.cta_label.trim();
      const url = values.cta_url.trim();
      if (label && !url) ctx.addIssue({ code: 'custom', path: ['cta_url'], message: t(`${V}.ctaBoth`) });
      if (url && !label) ctx.addIssue({ code: 'custom', path: ['cta_label'], message: t(`${V}.ctaBoth`) });
    });
};
