import { z } from 'zod';
import { isFlowVariableToken, HTTPS_URL } from '@duncit/regex';
import type { Translate } from '../../i18n';
import { CAPTION_LIMIT, MAX_ROUTES, MAX_TAKEOVER_HOURS, MEDIA_KINDS, TEXT_LIMIT } from '../../limits';

/**
 * The WhatsApp bot steps' settings — the same checks the server's
 * checkSendText, checkSendMedia and checkRouter make, with the same limits
 * (see limits.ts). Keyword and note lengths have no server limit; they are
 * bounded here the way the trigger's keywords are.
 */

const KEYWORDS_MAX = 500;
const NOTE_MAX = 500;
const FILE_NAME_MAX = 200;
const INPUT_MAX = 2000;

export const sendTextSchema = (t: Translate) =>
  z.object({
    text: z
      .string()
      .trim()
      .min(1, t('ai.automation.inspector.text.required'))
      .max(TEXT_LIMIT, t('ai.automation.inspector.text.tooLong', { vars: { max: TEXT_LIMIT } })),
  });
export type SendTextValues = z.infer<ReturnType<typeof sendTextSchema>>;

/** An https:// link, or one {{variable}} that holds it per contact. */
const isMediaSource = (value: string): boolean => HTTPS_URL.test(value) || isFlowVariableToken(value);

export const sendMediaSchema = (t: Translate) =>
  z.object({
    media_kind: z.enum(MEDIA_KINDS),
    media_url: z.string().trim().refine(isMediaSource, t('ai.automation.inspector.media.urlInvalid')),
    caption: z.string().max(CAPTION_LIMIT, t('ai.automation.inspector.media.captionTooLong', { vars: { max: CAPTION_LIMIT } })),
    file_name: z.string().trim().max(FILE_NAME_MAX),
  });
export type SendMediaValues = z.infer<ReturnType<typeof sendMediaSchema>>;

export const keywordRouterSchema = (t: Translate) =>
  z.object({
    input: z.string().trim().max(INPUT_MAX),
    routes: z
      .array(z.object({ keywords: z.string().trim().min(1, t('ai.automation.inspector.router.keywordsRequired')).max(KEYWORDS_MAX) }))
      .min(1, t('ai.automation.inspector.router.routesRange', { vars: { max: MAX_ROUTES } }))
      .max(MAX_ROUTES, t('ai.automation.inspector.router.routesRange', { vars: { max: MAX_ROUTES } })),
  });
export type KeywordRouterValues = z.infer<ReturnType<typeof keywordRouterSchema>>;

export const handoverSchema = (t: Translate) =>
  z.object({
    hours: z.coerce
      .number()
      .int(t('ai.automation.inspector.handover.hoursInvalid', { vars: { max: MAX_TAKEOVER_HOURS } }))
      .min(1, t('ai.automation.inspector.handover.hoursInvalid', { vars: { max: MAX_TAKEOVER_HOURS } }))
      .max(MAX_TAKEOVER_HOURS, t('ai.automation.inspector.handover.hoursInvalid', { vars: { max: MAX_TAKEOVER_HOURS } })),
    note: z.string().max(NOTE_MAX),
  });
export type HandoverValues = z.infer<ReturnType<typeof handoverSchema>>;

/** The onboarding step: one of the actions the server offers — the same check as the server's "Pick an onboarding action". */
export const onboardingActionSchema = (t: Translate, actions: readonly string[]) =>
  z.object({
    action: z.string().refine((value) => actions.includes(value), t('ai.automation.inspector.onboarding.actionRequired')),
  });
export type OnboardingActionValues = z.infer<ReturnType<typeof onboardingActionSchema>>;
