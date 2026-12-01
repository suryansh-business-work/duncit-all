import { z } from 'zod';
import { isEmail } from '@duncit/regex';
import { htmlToText } from '@duncit/rich-text';
import type { T } from '../../labels';
import { audienceSchema, fromChoice, NO_AUDIENCE, toAudienceInput, type AudienceValue } from '../../wizard/audience/audience';
import { asCopy, detailsShape, NOW, scheduleProblem, scheduleShape, type DetailsValues, type ScheduleValues } from '../../wizard/schema';
import type { EmailBodyMode, EmailCampaignInput, EmailCampaignSource, EmailPreviewInput } from '../queries';

export const SUBJECT_MIN = 3;
export const SUBJECT_MAX = 180;
export const PREHEADER_MAX = 200;
const MJML_MIN = 20;

/** The four ways to write the body. Code and the designer write the same MJML. */
export const EDITORS = ['CODE', 'DESIGN', 'RICH', 'TEXT'] as const;
export type EmailEditor = (typeof EDITORS)[number];

/** Each way keeps its own text, so looking at another one loses nothing. */
export type BodyField = 'mjml' | 'rich' | 'text';

export const BODY_FIELD: Readonly<Record<EmailEditor, BodyField>> = { CODE: 'mjml', DESIGN: 'mjml', RICH: 'rich', TEXT: 'text' };
const BODY_MODE: Readonly<Record<EmailEditor, EmailBodyMode>> = { CODE: 'MJML', DESIGN: 'MJML', RICH: 'RICH', TEXT: 'TEXT' };
const EDITOR_OF: Readonly<Record<EmailBodyMode, EmailEditor>> = { MJML: 'CODE', RICH: 'RICH', TEXT: 'TEXT' };

export interface EmailCampaignValues extends DetailsValues, ScheduleValues {
  audience: AudienceValue;
  subject: string;
  preheader: string;
  reply_to: string;
  editor: EmailEditor;
  mjml: string;
  rich: string;
  text: string;
}

type Body = Pick<EmailCampaignValues, 'editor' | BodyField>;

/** Why the body cannot be sent as it is. */
function bodyProblem(t: T, values: Body): string | null {
  const body = values[BODY_FIELD[values.editor]];
  switch (BODY_MODE[values.editor]) {
    case 'MJML':
      return body.trim().length >= MJML_MIN && body.toLowerCase().includes('<mjml') ? null : t('marketing.campaigns.email.mjmlProblem');
    case 'RICH':
      // A picture on its own is an email too.
      return htmlToText(body) || body.includes('<img') ? null : t('marketing.campaigns.email.bodyEmpty');
    default:
      return body.trim() ? null : t('marketing.campaigns.email.bodyEmpty');
  }
}

/** An email that can be sent. A draft is held to less: its name and who it is for. */
export const emailCampaignSchema = (t: T) =>
  z
    .object({
      audience: audienceSchema(t),
      ...detailsShape(t),
      subject: z
        .string()
        .trim()
        .min(SUBJECT_MIN, t('marketing.campaigns.email.subjectShort', { vars: { min: SUBJECT_MIN } }))
        .max(SUBJECT_MAX, t('marketing.campaigns.email.subjectLong', { vars: { max: SUBJECT_MAX } })),
      preheader: z.string().trim().max(PREHEADER_MAX, t('marketing.campaigns.email.preheaderLong', { vars: { max: PREHEADER_MAX } })),
      reply_to: z
        .string()
        .trim()
        .refine((value) => !value || isEmail(value), t('marketing.campaigns.email.replyToInvalid')),
      editor: z.enum(EDITORS),
      mjml: z.string(),
      rich: z.string(),
      text: z.string(),
      ...scheduleShape(),
    })
    .superRefine((values, context) => {
      const body = bodyProblem(t, values);
      if (body) context.addIssue({ code: 'custom', path: [BODY_FIELD[values.editor]], message: body });
      const schedule = scheduleProblem(t, values, Date.now());
      if (schedule) context.addIssue({ code: 'custom', path: ['at'], message: schedule });
    });

/** What an untouched MJML body starts as: something to write over, never anybody's finished email. */
export const starterMjml = (t: T): string => `<mjml>
  <mj-body background-color="#f8fafc">
    <mj-section padding="28px 20px 8px">
      <mj-column>
        <mj-text font-size="26px" line-height="34px" font-weight="700" color="#111827">${t('marketing.campaigns.email.starterTitle')}</mj-text>
        <mj-text font-size="16px" line-height="24px" color="#4b5563">${t('marketing.campaigns.email.starterText')}</mj-text>
      </mj-column>
    </mj-section>
  </mj-body>
</mjml>`;

export const blankEmailCampaign = (t: T): EmailCampaignValues => ({
  ...NOW,
  name: '',
  description: '',
  audience: NO_AUDIENCE,
  subject: '',
  preheader: '',
  reply_to: '',
  editor: 'CODE',
  mjml: starterMjml(t),
  rich: '',
  text: '',
});

/** A stored campaign, as the form opens it: its own text in its own editor. */
export function fromEmailCampaign(t: T, { campaign, email }: EmailCampaignSource): EmailCampaignValues {
  const blank = { ...blankEmailCampaign(t), name: campaign.name, description: campaign.description };
  if (!email) return blank;
  const editor = EDITOR_OF[email.body_mode];
  return {
    ...blank,
    audience: fromChoice(email.audience),
    subject: email.subject,
    preheader: email.preheader,
    reply_to: email.reply_to,
    editor,
    [BODY_FIELD[editor]]: email.body || blank[BODY_FIELD[editor]],
    ignore_quiet: email.ignore_quiet,
    ...(campaign.scheduled_at ? { when: 'LATER' as const, at: campaign.scheduled_at } : {}),
  };
}

export const copyOfEmailCampaign = (t: T, source: EmailCampaignSource): EmailCampaignValues => asCopy(t, fromEmailCampaign(t, source));

export const toPreviewInput = (values: Pick<EmailCampaignValues, 'subject' | 'preheader' | 'reply_to' | 'editor' | BodyField>): EmailPreviewInput => ({
  subject: values.subject.trim(),
  preheader: values.preheader.trim(),
  reply_to: values.reply_to.trim(),
  body_mode: BODY_MODE[values.editor],
  body: values[BODY_FIELD[values.editor]],
});

/** The form as the API takes it, kept as a draft. Null while no audience is picked, which the API needs even of a draft. */
export function toDraftInput(values: EmailCampaignValues, id: string | undefined): EmailCampaignInput | null {
  const audience = toAudienceInput(values.audience);
  if (!audience) return null;
  return {
    ...toPreviewInput(values),
    ...(id ? { id } : {}),
    name: values.name.trim(),
    description: values.description.trim(),
    audience,
    ignore_quiet: values.ignore_quiet,
    schedule: { when: 'DRAFT' },
  };
}
