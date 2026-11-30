import type { T } from '../labels';
import type { EmailEditor } from './email-campaign-form/email-campaign.types';
import type { EmailBodyMode } from './queries';

// Every key is written out: the translation gate greps for the literal.

/** A way to write the body, as its button says it. */
export const editorLabel = (t: T, editor: EmailEditor): string =>
  ({
    CODE: t('marketing.campaigns.email.editorCode'),
    DESIGN: t('marketing.campaigns.email.editorDesign'),
    RICH: t('marketing.campaigns.email.editorRich'),
    TEXT: t('marketing.campaigns.email.editorText'),
  })[editor];

/** How a stored email was written. */
export const bodyModeLabel = (t: T, mode: EmailBodyMode): string =>
  ({
    MJML: t('marketing.campaigns.email.modeMjml'),
    RICH: t('marketing.campaigns.email.editorRich'),
    TEXT: t('marketing.campaigns.email.editorText'),
  })[mode];

/** A variable as it is written in an email. */
export const written = (name: string): string => `{{${name}}}`;

/** The same, with what to say to somebody it is not known about. */
export const writtenWithFallback = (name: string, fallback: string): string => `{{${name}|${fallback}}}`;

/** The tags a tracked link to a Duncit page carries. The last is made from the campaign's own name. */
export const UTM_SAMPLE = 'utm_source=email&utm_medium=campaign&utm_campaign=…';
