/**
 * AiSensy's campaigns and templates, read once and kept five minutes: what is
 * kept, what is not (a failed read), and the lookups every reader shares.
 */
jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn() } } }));
jest.mock('@modules/platform/aisensy/aisensy.project', () => ({
  isProjectApiConfigured: jest.fn(),
  listCampaigns: jest.fn(),
  listTemplatesDetailed: jest.fn(),
}));

import { logs } from '@observability/log';
import { isProjectApiConfigured, listCampaigns, listTemplatesDetailed, type AisensyCampaign, type AisensyTemplate } from '@modules/platform/aisensy/aisensy.project';
import { campaignTemplatePairs, catalogue, forgetCatalogue, templateOfCampaign, templatesNamed, type Catalogue } from '../../delivery.catalogue';

const configured = jest.mocked(isProjectApiConfigured);
const campaigns = jest.mocked(listCampaigns);
const templates = jest.mocked(listTemplatesDetailed);

const campaign = (name: string, template_name: string): AisensyCampaign => ({ id: `id-${name}`, name, status: 'LIVE', template_name, type: 'API', media_url: '', media_filename: '' });
const template = (name: string, language: string, id = `${name}-${language}`): AisensyTemplate => ({
  id,
  name,
  status: 'APPROVED',
  category: 'UTILITY',
  language,
  body: '',
  param_count: 0,
  header: '',
  header_format: '',
  needs_media: false,
  footer: '',
  buttons: [],
  cta_buttons: [],
  rejected_reason: '',
  quality: '',
});

const T0 = 1_764_936_000_000;
const MINUTE = 60_000;

beforeEach(() => {
  forgetCatalogue();
  configured.mockReset().mockResolvedValue(true);
  campaigns.mockReset().mockResolvedValue([campaign('welcome', 'welcome_tpl')]);
  templates.mockReset().mockResolvedValue({ templates: [template('welcome_tpl', 'en')], truncated: false });
});

describe('catalogue', () => {
  it('reads both lists once and keeps them, with when and how complete', async () => {
    const first = await catalogue(false, Date.now());
    expect(first).toMatchObject({ campaigns: [{ name: 'welcome' }], templates: [{ name: 'welcome_tpl' }], truncated: false, error: '' });
    expect(first.fetched_at).toBeInstanceOf(Date);
    expect(await catalogue(false, (first.fetched_at as Date).getTime() + 4 * MINUTE)).toBe(first);
    expect(campaigns).toHaveBeenCalledTimes(1);
    expect(templates).toHaveBeenCalledTimes(1);
  });

  it('reads again once five minutes have passed, or when asked for a fresh copy', async () => {
    const first = await catalogue();
    const at = (first.fetched_at as Date).getTime();
    await catalogue(false, at + 5 * MINUTE);
    expect(campaigns).toHaveBeenCalledTimes(2);
    await catalogue(true, at);
    expect(campaigns).toHaveBeenCalledTimes(3);
  });

  it('passes on that AiSensy cut the template list short', async () => {
    templates.mockResolvedValue({ templates: [], truncated: true });
    expect((await catalogue(true)).truncated).toBe(true);
  });

  it('shares one read between callers who ask at the same time', async () => {
    const [a, b] = await Promise.all([catalogue(true), catalogue(true)]);
    expect(a).toBe(b);
    expect(campaigns).toHaveBeenCalledTimes(1);
  });

  it('says the Project API is not set up, asks nothing, and keeps nothing', async () => {
    configured.mockResolvedValue(false);
    const answer = await catalogue(false, T0);
    expect(answer).toEqual({ campaigns: [], templates: [], truncated: false, fetched_at: null, error: 'AiSensy Project API is not configured in the Tech portal' });
    expect(campaigns).not.toHaveBeenCalled();
    configured.mockResolvedValue(true);
    expect((await catalogue(false, T0)).error).toBe('');
  });

  it('turns a failed read into an error it does not keep, and logs it', async () => {
    const failure = new Error(`AiSensy down ${'x'.repeat(400)}`);
    campaigns.mockRejectedValueOnce(failure);
    const answer = await catalogue();
    expect(answer.error).toHaveLength(300);
    expect(answer.error.startsWith('AiSensy down')).toBe(true);
    expect(answer.fetched_at).toBeNull();
    expect(logs.server.warn).toHaveBeenCalledWith('whatsapp', 'deliveryCatalogue', { error: failure });
    expect((await catalogue()).error).toBe('');
  });

  it('words a failure that is not an Error plainly', async () => {
    templates.mockRejectedValueOnce('timeout');
    expect((await catalogue()).error).toBe('AiSensy did not answer');
  });

  it('forgets what it read when told to', async () => {
    await catalogue();
    forgetCatalogue();
    await catalogue();
    expect(campaigns).toHaveBeenCalledTimes(2);
  });
});

describe('the lookups', () => {
  const cat: Catalogue = {
    campaigns: [campaign('welcome', 'welcome_tpl'), campaign('orphan', 'gone_tpl'), campaign('bare', '')],
    templates: [template('welcome_tpl', 'en'), template('welcome_tpl', 'hi'), template('promo', 'en_US')],
    truncated: false,
    fetched_at: new Date(T0),
    error: '',
  };

  it('finds the template a campaign sends, and nothing for an unknown campaign or template', () => {
    expect(templateOfCampaign(cat, 'welcome')?.id).toBe('welcome_tpl-en');
    expect(templateOfCampaign(cat, 'orphan')).toBeUndefined();
    expect(templateOfCampaign(cat, 'nobody')).toBeUndefined();
  });

  it('pairs every campaign bound to a template with it', () => {
    expect(campaignTemplatePairs(cat)).toEqual([
      { c: 'welcome', t: 'welcome_tpl' },
      { c: 'orphan', t: 'gone_tpl' },
    ]);
  });

  it('finds templates by exact name, optionally one language, whatever the case', () => {
    expect(templatesNamed(cat, ' welcome_tpl ').map((entry) => entry.language)).toEqual(['en', 'hi']);
    expect(templatesNamed(cat, 'welcome_tpl', ' HI ').map((entry) => entry.language)).toEqual(['hi']);
    expect(templatesNamed(cat, 'promo', 'en_us')).toHaveLength(1);
    expect(templatesNamed(cat, 'welcome_tpl', null)).toHaveLength(2);
    expect(templatesNamed(cat, 'welcome')).toEqual([]);
  });
});
