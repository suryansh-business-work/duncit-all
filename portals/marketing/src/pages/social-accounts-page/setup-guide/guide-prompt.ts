import type { useTranslation } from '@duncit/app-settings';
import { SOCIAL_ACCOUNTS_PATH, integrationsPath } from '../../../lib/routes';
import { PLATFORM_LABEL } from '../copy';
import type { SocialPlatform } from '../queries';
import { GUIDE_RULES, GUIDE_STEPS } from './guide-copy';
import type { SocialSetupField, SocialSetupGuide } from './setupGuide.queries';

type Translate = ReturnType<typeof useTranslation>['t'];

interface PromptInput {
  t: Translate;
  platform: SocialPlatform;
  guide: SocialSetupGuide;
  /** This console's own address, so the links in the prompt open the environment the reader is on. */
  origin: string;
}

const WEBHOOKS_TAB = `${SOCIAL_ACCOUNTS_PATH}?selectedtab=webhooks`;

function fieldLine({ label, required, secret }: SocialSetupField, t: Translate): string {
  if (required && secret) return t('marketing.socialGuide.prompt.fieldRequiredSecret', { vars: { label } });
  if (required) return t('marketing.socialGuide.prompt.fieldRequired', { vars: { label } });
  return secret ? t('marketing.socialGuide.prompt.fieldSecret', { vars: { label } }) : label;
}

/** The webhook's lines, on a network that has one. */
function webhookFacts({ t, guide, origin }: PromptInput): string[] {
  if (!guide.webhook) return [];
  return [
    t('marketing.socialGuide.prompt.factWebhooksTab', { vars: { url: `${origin}${WEBHOOKS_TAB}` } }),
    t('marketing.socialGuide.prompt.factWebhook', { vars: { url: guide.webhook.callback_url } }),
    ...guide.webhook.objects.map(({ object, fields }) =>
      t('marketing.socialGuide.prompt.factWebhookFields', { vars: { object, list: fields.join(', ') } }),
    ),
  ];
}

function facts(input: PromptInput): string[] {
  const { t, guide, origin } = input;
  const domain = URL.canParse(guide.callback_url) ? new URL(guide.callback_url).hostname : '';
  return [
    t('marketing.socialGuide.prompt.factConsole', { vars: { url: guide.console_url } }),
    ...(guide.docs_url ? [t('marketing.socialGuide.prompt.factDocs', { vars: { url: guide.docs_url } })] : []),
    t('marketing.socialGuide.prompt.factIntegrations', { vars: { url: `${origin}${integrationsPath(guide.category)}` } }),
    t('marketing.socialGuide.prompt.factAccounts', { vars: { url: `${origin}${SOCIAL_ACCOUNTS_PATH}` } }),
    t('marketing.socialGuide.prompt.factCallback', { vars: { url: guide.callback_url } }),
    ...(domain ? [t('marketing.socialGuide.prompt.factDomain', { vars: { domain } })] : []),
    t('marketing.socialGuide.prompt.factPermissions', { vars: { list: guide.permissions.join(', ') } }),
    t('marketing.socialGuide.prompt.factFields', {
      vars: { app: guide.app_label, list: guide.fields.map((field) => fieldLine(field, t)).join(', ') },
    }),
    ...webhookFacts(input),
    t('marketing.socialGuide.prompt.factWebsite', { vars: { url: guide.website_url } }),
    t('marketing.socialGuide.prompt.factPrivacy', { vars: { url: guide.privacy_url } }),
    t('marketing.socialGuide.prompt.factTerms', { vars: { url: guide.terms_url } }),
  ];
}

const bullets = (lines: readonly string[]) => lines.map((line) => `- ${line}`).join('\n');
const numbered = (lines: readonly string[]) => lines.map((line, index) => `${index + 1}. ${line}`).join('\n');

/** The whole prompt for one network, ready to paste into Claude Cowork. */
export function buildSetupPrompt(input: PromptInput): string {
  const { t, platform, guide } = input;
  const vars = { network: t(PLATFORM_LABEL[platform]), app: guide.app_label };
  return [
    t('marketing.socialGuide.prompt.task', { vars }),
    t('marketing.socialGuide.prompt.browser'),
    `${t('marketing.socialGuide.prompt.factsTitle')}\n${bullets(facts(input))}`,
    `${t('marketing.socialGuide.prompt.stepsTitle')}\n${numbered(GUIDE_STEPS[platform].map((key) => t(key, { vars })))}`,
    `${t('marketing.socialGuide.prompt.rulesTitle')}\n${bullets(GUIDE_RULES.map((key) => t(key)))}`,
    `${t('marketing.socialGuide.prompt.reportTitle')}\n${t('marketing.socialGuide.prompt.report')}`,
  ].join('\n\n');
}
