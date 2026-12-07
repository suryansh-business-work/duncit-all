import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { trimTrailingSlash } from '@utils/url';
import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { isAisensyConfigured } from '@modules/platform/aisensy/aisensy.gateway';
import { isProjectApiConfigured, listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { WaCampaignNameModel } from '@modules/crm/marketing/waCampaignName.model';
import { WA_VARIABLES } from '@modules/crm/marketing/waCampaign.recipients';
import { envEntryService } from '@modules/platform/envEntry/envEntry.service';
import { MailAutomationAccountModel } from '@modules/platform/mailAutomation/mailAutomation.model';
import { AiPromptModel } from '@modules/ai/prompt/prompt.model';
import { detectVariables, emailTemplateService } from '@modules/content/emailTemplate/emailTemplate.service';
import { CHROME_VARS } from '@services/email/catalogue';
import { EMAIL_CATEGORIES } from '@services/email/email.provider';
import { aisensyCredentials, isDefaultAccount } from '@modules/platform/aisensy/aisensy.accounts';
import { connectedAccounts } from '@modules/crm/whatsapp/whatsapp.accounts';
import { DEFAULT_PROVIDER, type AutomationChannel, type WhatsappProvider } from './automation.model';
import { kindsFor } from './automation.graph';
import { onboardingActionOptions } from './bot/bot.onboarding.actions';

/**
 * Everything the builder's step settings pick from, in one read.
 *
 * The AI portal has an AI seat, not a Communications or Tech one, so it cannot
 * ask those consoles' queries for their campaigns, templates and mailboxes.
 * This is the AI portal's own, read-only view of exactly the pieces a flow
 * step needs — names and shapes, never a credential.
 */

export const WHATSAPP_WEBHOOK_PATH = '/automation/whatsapp/inbound';

/** Variables a template must not ask the operator for: sendEmail supplies them. */
const CHROME_KEYS = new Set(CHROME_VARS.map((row) => row.key));

/** Where AiSensy posts a number's replies: the main number on the bare path, any other under its key. */
function webhookUrl(serverUrl: string, account?: string | null): string {
  const path = isDefaultAccount(account) ? WHATSAPP_WEBHOOK_PATH : `${WHATSAPP_WEBHOOK_PATH}/${account}`;
  return `${trimTrailingSlash(serverUrl)}${path}`;
}

/** Whether this AiSensy number can send templates: the main number's key, or the number's own. */
async function campaignKeySet(account?: string | null): Promise<boolean> {
  if (isDefaultAccount(account)) return isAisensyConfigured();
  return Boolean((await aisensyCredentials(account)).apiKey);
}

/** An OpenWA bot has no templates or webhook to show; it is ready when a number is linked. */
async function openWaOptions() {
  return { whatsapp_configured: (await connectedAccounts()).length > 0 };
}

async function whatsappOptions(account?: string | null) {
  const [configured, projectConfigured] = await Promise.all([campaignKeySet(account), isProjectApiConfigured(account)]);
  let campaigns: Awaited<ReturnType<typeof listCampaigns>> = [];
  let templates: Awaited<ReturnType<typeof listTemplates>> = [];
  if (projectConfigured) {
    try {
      [campaigns, templates] = await Promise.all([listCampaigns(account), listTemplates(account)]);
    } catch (error) {
      // The Project API is a second credential; a flow can still name a campaign by hand.
      logs.server.warn('automation', 'options', { error, msg: 'AiSensy Project API could not be read' });
    }
  }
  const [saved, secret, { serverUrl }] = await Promise.all([
    WaCampaignNameModel.find().sort({ name: 1 }).lean(),
    getRuntimeEnvValue('AISENSY_WEBHOOK_SECRET'),
    getUrlConfigs(),
  ]);
  return {
    whatsapp_configured: configured,
    project_configured: projectConfigured,
    campaigns,
    templates,
    saved_campaign_names: saved.map((row: any) => ({ id: String(row._id), name: row.name, description: row.description ?? '' })),
    webhook_url: webhookUrl(serverUrl, account),
    webhook_secret_set: Boolean(secret),
  };
}

async function emailOptions() {
  const [entries, templates, mailboxes] = await Promise.all([
    envEntryService.list({ category: 'EMAIL', is_active: true }),
    emailTemplateService.list(),
    MailAutomationAccountModel.find().select('email display_name is_active').sort({ email: 1 }).lean(),
  ]);
  return {
    // `list` answers with the public shape: the non-secret fields as key/value pairs.
    email_senders: entries.map((entry: any) => ({
      id: String(entry.id),
      name: entry.name,
      from_address: String(
        (entry.config as Array<{ key: string; value: string }> | undefined)?.find((pair) => pair.key === 'from_address')?.value ?? ''
      ),
      is_default: Boolean(entry.is_default),
    })),
    email_templates: templates.map((tpl: any) => {
      const declared: string[] = (tpl.variables ?? []).map((row: { key: string }) => row.key);
      const detected = detectVariables(tpl.mjml ?? '');
      const variables = [...new Set([...declared, ...detected])].filter(
        (key) => !key.startsWith('t:') && !CHROME_KEYS.has(key) && key !== 'name'
      );
      return { slug: tpl.slug, name: tpl.name, subject: tpl.subject, variables };
    }),
    email_categories: [...EMAIL_CATEGORIES],
    mailboxes: mailboxes.map((row: any) => ({
      email: row.email,
      display_name: row.display_name ?? '',
      is_active: row.is_active !== false,
    })),
  };
}

function channelOptions(channel: AutomationChannel, provider: WhatsappProvider, account?: string | null) {
  if (channel === 'EMAIL') return emailOptions();
  return provider === 'OPENWA' ? openWaOptions() : whatsappOptions(account);
}

export async function automationOptions(
  channel: AutomationChannel,
  provider: WhatsappProvider = DEFAULT_PROVIDER,
  account?: string | null
) {
  const [prompts, options] = await Promise.all([
    AiPromptModel.find({ is_active: { $ne: false } }).select('name category kind').sort({ kind: 1, name: 1 }).lean(),
    channelOptions(channel, provider, account),
  ]);
  return {
    channel,
    node_kinds: [...kindsFor(channel, provider)],
    variables: WA_VARIABLES.map((row) => ({ name: row.name, description: row.description })),
    prompts: prompts.map((row: any) => ({ id: String(row._id), name: row.name, category: row.category ?? '', kind: row.kind })),
    // Every field the schema declares, whatever the channel — the client reads one shape.
    whatsapp_configured: false,
    project_configured: false,
    campaigns: [],
    templates: [],
    saved_campaign_names: [],
    webhook_url: '',
    webhook_secret_set: false,
    email_senders: [],
    email_templates: [],
    email_categories: [],
    mailboxes: [],
    onboarding_actions: channel === 'WHATSAPP' && provider === 'OPENWA' ? onboardingActionOptions() : [],
    ...options,
  };
}
