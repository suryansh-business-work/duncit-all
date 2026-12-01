import { z } from 'zod';

import { normalizedRichHtml } from '@/components/rich-text';
import type { Translate } from '@/i18n/fallback';

/** How the body is written: a saved template (filled from the lead), plain text or rich text. */
export const LEAD_EMAIL_MODES = ['template', 'text', 'rich'] as const;
export type LeadEmailMode = (typeof LEAD_EMAIL_MODES)[number];

type LeadEmailField = 'template_id' | 'subject' | 'message' | 'rich_html';

/**
 * An email to a lead contact — the portal's compose window, whose Send stays
 * off until there is an address and, for plain or rich text, a subject and a
 * message, or a picked template. The same rules, worded, so the phone says
 * what is missing.
 */
export const makeLeadEmailSchema = (t: Translate) =>
  z
    .object({
      provider_id: z.string(),
      to: z.string().trim().min(1, t('crmApp.compose.toRequired')),
      mode: z.enum(LEAD_EMAIL_MODES),
      subject: z.string().trim(),
      message: z.string().trim(),
      rich_html: z.string(),
      template_id: z.string(),
      /** The picked template's placeholder values, as edited. */
      template_vars: z.record(z.string(), z.string()),
    })
    .superRefine((values, ctx) => {
      const need = (path: LeadEmailField, filled: boolean, message: string) => {
        if (!filled) ctx.addIssue({ code: 'custom', path: [path], message });
      };
      if (values.mode === 'template') {
        need('template_id', Boolean(values.template_id), t('crmApp.compose.templateRequired'));
        return;
      }
      need('subject', Boolean(values.subject), t('crmApp.compose.subjectRequired'));
      const missing = t('crmApp.compose.messageRequired');
      if (values.mode === 'text') need('message', Boolean(values.message), missing);
      else need('rich_html', Boolean(normalizedRichHtml(values.rich_html)), missing);
    });

export type LeadEmailValues = z.infer<ReturnType<typeof makeLeadEmailSchema>>;

/** The body a template renders to, with its subject and the files it attaches. */
export interface TemplateBody {
  subject: string;
  html: string;
  ready: boolean;
  attachments: { url: string; name?: string | null }[];
}

export const emptyTemplateBody: TemplateBody = {
  subject: '',
  html: '',
  ready: false,
  attachments: [],
};

/**
 * A fresh email to this address, regarding the lead (the portal's default
 * subject): in plain text, or in rich text when a body is already written (an
 * Ask AI draft).
 */
export const leadEmailDefaults = (
  to: string,
  subject: string,
  initialBody?: string | null,
): LeadEmailValues => ({
  provider_id: '',
  to,
  mode: initialBody ? 'rich' : 'text',
  subject,
  message: '',
  rich_html: initialBody ?? '',
  template_id: '',
  template_vars: {},
});
