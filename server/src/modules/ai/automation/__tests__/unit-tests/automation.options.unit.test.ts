import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { isAisensyConfigured } from '@modules/platform/aisensy/aisensy.gateway';
import { isProjectApiConfigured, listCampaigns, listTemplates } from '@modules/platform/aisensy/aisensy.project';
import { WaCampaignNameModel } from '@modules/crm/marketing/waCampaignName.model';
import { envEntryService } from '@modules/platform/envEntry/envEntry.service';
import { MailAutomationAccountModel } from '@modules/platform/mailAutomation/mailAutomation.model';
import { AiPromptModel } from '@modules/ai/prompt/prompt.model';
import { detectVariables, emailTemplateService } from '@modules/content/emailTemplate/emailTemplate.service';
import { aisensyCredentials } from '@modules/platform/aisensy/aisensy.accounts';
import { connectedAccounts } from '@modules/crm/whatsapp/whatsapp.accounts';
import { automationOptions, WHATSAPP_WEBHOOK_PATH } from '../../automation.options';

jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn() }));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn() }));
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));
jest.mock('@modules/platform/aisensy/aisensy.gateway', () => ({ isAisensyConfigured: jest.fn() }));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  isProjectApiConfigured: jest.fn(),
  listCampaigns: jest.fn(),
  listTemplates: jest.fn(),
}));
jest.mock('@modules/crm/marketing/waCampaignName.model', () => ({ WaCampaignNameModel: { find: jest.fn() } }));
jest.mock('@modules/crm/marketing/waCampaign.recipients', () => ({
  WA_VARIABLES: [{ name: 'first_name', description: 'First name', extra: 'not sent' }],
}));
jest.mock('@modules/platform/envEntry/envEntry.service', () => ({ envEntryService: { list: jest.fn() } }));
jest.mock('@modules/platform/mailAutomation/mailAutomation.model', () => ({ MailAutomationAccountModel: { find: jest.fn() } }));
jest.mock('@modules/ai/prompt/prompt.model', () => ({ AiPromptModel: { find: jest.fn() } }));
jest.mock('@modules/content/emailTemplate/emailTemplate.service', () => ({
  detectVariables: jest.fn(),
  emailTemplateService: { list: jest.fn() },
}));
jest.mock('@services/email/catalogue', () => ({ CHROME_VARS: [{ key: 'unsubscribe_url' }] }));
jest.mock('@services/email/email.provider', () => ({ EMAIL_CATEGORIES: ['TRANSACTIONAL', 'MARKETING'] }));
jest.mock('@modules/platform/aisensy/aisensy.accounts', () => ({
  aisensyCredentials: jest.fn(),
  isDefaultAccount: (key: string | null | undefined) => !key || key === 'default',
}));
jest.mock('@modules/crm/whatsapp/whatsapp.accounts', () => ({ connectedAccounts: jest.fn() }));

const env: Record<string, string> = {};

/** A Mongoose query chain (`find().select().sort().lean()` or a shorter one) resolving to `rows`. */
const chain = (rows: unknown[]) => {
  const query = { select: jest.fn(), sort: jest.fn(), lean: jest.fn().mockResolvedValue(rows) };
  query.select.mockReturnValue(query);
  query.sort.mockReturnValue(query);
  return query;
};

const campaigns = [{ id: 'c1', name: 'welcome' }];
const templates = [{ id: 't1', name: 'welcome_v2' }];

beforeEach(() => {
  for (const key of Object.keys(env)) delete env[key];
  (getRuntimeEnvValue as jest.Mock).mockImplementation(async (key: string) => env[key] ?? '');
  (getUrlConfigs as jest.Mock).mockResolvedValue({ serverUrl: 'https://api.duncit.com//' });
  (AiPromptModel.find as jest.Mock).mockReturnValue(chain([{ _id: 'p1', name: 'Reply', kind: 'COMPOSE' }, { _id: 'p2', name: 'Sort', category: 'Sales', kind: 'CLASSIFY' }]));
  (WaCampaignNameModel.find as jest.Mock).mockReturnValue(chain([{ _id: 'w1', name: 'promo' }, { _id: 'w2', name: 'welcome', description: 'First hello' }]));
  (isAisensyConfigured as jest.Mock).mockResolvedValue(true);
  (isProjectApiConfigured as jest.Mock).mockResolvedValue(true);
  (listCampaigns as jest.Mock).mockResolvedValue(campaigns);
  (listTemplates as jest.Mock).mockResolvedValue(templates);
  (connectedAccounts as jest.Mock).mockResolvedValue([]);
  (envEntryService.list as jest.Mock).mockResolvedValue([
    { id: 1, name: 'Main', config: [{ key: 'host', value: 'smtp' }, { key: 'from_address', value: 'hi@duncit.com' }], is_default: true },
    { id: 2, name: 'Bare' },
  ]);
  (emailTemplateService.list as jest.Mock).mockResolvedValue([
    { slug: 'welcome', name: 'Welcome', subject: 'Hi', variables: [{ key: 'city' }, { key: 'name' }], mjml: '<mjml/>' },
    { slug: 'plain', name: 'Plain', subject: 'Yo' },
  ]);
  (detectVariables as jest.Mock).mockImplementation((mjml: string) => (mjml ? ['city', 'pod', 't:footer', 'unsubscribe_url'] : []));
  (MailAutomationAccountModel.find as jest.Mock).mockReturnValue(
    chain([{ email: 'a@duncit.com', display_name: 'Desk', is_active: false }, { email: 'b@duncit.com' }])
  );
});

describe('every channel', () => {
  it('lists the active prompts and the shared variables, in one shape', async () => {
    const options = await automationOptions('EMAIL');
    expect(AiPromptModel.find).toHaveBeenCalledWith({ is_active: { $ne: false } });
    expect(options.prompts).toEqual([
      { id: 'p1', name: 'Reply', category: '', kind: 'COMPOSE' },
      { id: 'p2', name: 'Sort', category: 'Sales', kind: 'CLASSIFY' },
    ]);
    expect(options.variables).toEqual([{ name: 'first_name', description: 'First name' }]);
  });
});

describe('EMAIL', () => {
  it('reads senders, templates (without chrome and translation keys) and mailboxes', async () => {
    const options = await automationOptions('EMAIL');
    expect(envEntryService.list).toHaveBeenCalledWith({ category: 'EMAIL', is_active: true });
    expect(options.email_senders).toEqual([
      { id: '1', name: 'Main', from_address: 'hi@duncit.com', is_default: true },
      { id: '2', name: 'Bare', from_address: '', is_default: false },
    ]);
    expect(options.email_templates).toEqual([
      { slug: 'welcome', name: 'Welcome', subject: 'Hi', variables: ['city', 'pod'] },
      { slug: 'plain', name: 'Plain', subject: 'Yo', variables: [] },
    ]);
    expect(detectVariables).toHaveBeenLastCalledWith('');
    expect(options.email_categories).toEqual(['TRANSACTIONAL', 'MARKETING']);
    expect(options.mailboxes).toEqual([
      { email: 'a@duncit.com', display_name: 'Desk', is_active: false },
      { email: 'b@duncit.com', display_name: '', is_active: true },
    ]);
  });

  it('offers email steps only, leaves the WhatsApp fields at their blanks and reads nothing from WhatsApp', async () => {
    const options = await automationOptions('EMAIL', 'OPENWA');
    expect(options.node_kinds).toContain('send_email');
    expect(options.node_kinds).not.toContain('send_text');
    expect(options).toMatchObject({
      channel: 'EMAIL',
      whatsapp_configured: false,
      project_configured: false,
      campaigns: [],
      templates: [],
      saved_campaign_names: [],
      webhook_url: '',
      webhook_secret_set: false,
    });
    expect(connectedAccounts).not.toHaveBeenCalled();
    expect(isAisensyConfigured).not.toHaveBeenCalled();
  });
});

describe('WHATSAPP on OpenWA', () => {
  it('is ready once a number is linked, and offers files but no templates', async () => {
    (connectedAccounts as jest.Mock).mockResolvedValueOnce([{ key: 'default', status: 'CONNECTED' }]);
    const options = await automationOptions('WHATSAPP', 'OPENWA', 'acc-2');
    expect(options.whatsapp_configured).toBe(true);
    expect(options.node_kinds).toContain('send_media');
    expect(options.node_kinds).not.toContain('send_whatsapp');
    expect(options).toMatchObject({ project_configured: false, campaigns: [], templates: [], webhook_url: '' });
    expect(isProjectApiConfigured).not.toHaveBeenCalled();
    expect(listCampaigns).not.toHaveBeenCalled();
  });

  it('is not ready with no linked number', async () => {
    const options = await automationOptions('WHATSAPP', 'OPENWA');
    expect(options.whatsapp_configured).toBe(false);
  });
});

describe('WHATSAPP on AiSensy', () => {
  it('reads the main number by default: its key, its campaigns and templates, and the bare webhook', async () => {
    env.AISENSY_WEBHOOK_SECRET = 'shh';
    const options = await automationOptions('WHATSAPP');
    expect(isAisensyConfigured).toHaveBeenCalledTimes(1);
    expect(aisensyCredentials).not.toHaveBeenCalled();
    expect(isProjectApiConfigured).toHaveBeenCalledWith(undefined);
    expect(listCampaigns).toHaveBeenCalledWith(undefined);
    expect(listTemplates).toHaveBeenCalledWith(undefined);
    expect(options).toMatchObject({
      channel: 'WHATSAPP',
      whatsapp_configured: true,
      project_configured: true,
      campaigns,
      templates,
      saved_campaign_names: [
        { id: 'w1', name: 'promo', description: '' },
        { id: 'w2', name: 'welcome', description: 'First hello' },
      ],
      webhook_url: `https://api.duncit.com${WHATSAPP_WEBHOOK_PATH}`,
      webhook_secret_set: true,
    });
    expect(options.node_kinds).toContain('send_whatsapp');
    expect(options.node_kinds).not.toContain('send_media');
    expect(options.email_senders).toEqual([]);
  });

  it('treats `default` as the main number too', async () => {
    const options = await automationOptions('WHATSAPP', 'AISENSY', 'default');
    expect(aisensyCredentials).not.toHaveBeenCalled();
    expect(options.webhook_url).toBe(`https://api.duncit.com${WHATSAPP_WEBHOOK_PATH}`);
    expect(options.webhook_secret_set).toBe(false);
  });

  it('reads a second number’s own key and Project API, with its own webhook path', async () => {
    (aisensyCredentials as jest.Mock).mockResolvedValueOnce({ account: 'second', apiKey: 'k2', projectId: '', projectKey: '' });
    (isProjectApiConfigured as jest.Mock).mockResolvedValueOnce(false);
    const options = await automationOptions('WHATSAPP', 'AISENSY', 'second');
    expect(aisensyCredentials).toHaveBeenCalledWith('second');
    expect(isAisensyConfigured).not.toHaveBeenCalled();
    expect(isProjectApiConfigured).toHaveBeenCalledWith('second');
    expect(listCampaigns).not.toHaveBeenCalled();
    expect(options).toMatchObject({
      whatsapp_configured: true,
      project_configured: false,
      campaigns: [],
      templates: [],
      webhook_url: `https://api.duncit.com${WHATSAPP_WEBHOOK_PATH}/second`,
    });
  });

  it('says a second number without a campaign key cannot send templates, and lists its campaigns when its Project API is set', async () => {
    (aisensyCredentials as jest.Mock).mockResolvedValueOnce({ account: 'second', apiKey: '', projectId: 'p', projectKey: 'k' });
    const options = await automationOptions('WHATSAPP', 'AISENSY', 'second');
    expect(options.whatsapp_configured).toBe(false);
    expect(listCampaigns).toHaveBeenCalledWith('second');
    expect(listTemplates).toHaveBeenCalledWith('second');
    expect(options.campaigns).toEqual(campaigns);
  });

  it('still answers, with no campaigns, when the Project API cannot be read', async () => {
    const error = new Error('AiSensy down');
    (listTemplates as jest.Mock).mockRejectedValueOnce(error);
    const options = await automationOptions('WHATSAPP', 'AISENSY');
    expect(options).toMatchObject({ project_configured: true, campaigns: [], templates: [] });
    expect(logs.server.warn).toHaveBeenCalledWith('automation', 'options', { error, msg: 'AiSensy Project API could not be read' });
  });
});
