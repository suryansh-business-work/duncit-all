/**
 * The AiSensy Project API reader/writer, with the network faked at `fetch`.
 *
 * What matters here is what the console and the send path are told: whether
 * the credentials are usable, the exact request AiSensy receives (path, verb,
 * auth header, body), how a refusal is worded, and how AiSensy's two payload
 * dialects (its own Project API rows and Meta-shaped component rows) are read
 * into one template shape — including the paging walk that must neither
 * truncate a project past 100 rows nor spin on an endpoint that ignores `skip`.
 */
const mockEnv: Record<string, string> = {};
jest.mock('@config/runtimeEnv', () => ({
  getRuntimeEnvValue: jest.fn(async (key: string) => mockEnv[key] ?? ''),
}));

import { logs } from '@observability/log';
import {
  bracketedSample,
  createCampaign,
  createTemplate,
  deleteTemplate,
  isProjectApiConfigured,
  listAllDetailed,
  listCampaigns,
  listTemplates,
  listTemplatesDetailed,
  nextCursorOf,
  templatesPagePath,
  needsMedia,
  projectConfig,
} from '../../aisensy.project';
import { AisensyAccountModel } from '../../aisensy.accounts.model';

const PROJECT_ID = 'a1b2c3d4e5f6a1b2c3d4e5f6';
const BASE = `https://apis.aisensy.com/project-apis/v1/project/${PROJECT_ID}`;

const fetchMock = jest.fn();
const realFetch = global.fetch;

/** A fetch Response with only the two members the reader uses. */
const reply = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});

const configure = () => {
  mockEnv.AISENSY_PROJECT_ID = PROJECT_ID;
  mockEnv.AISENSY_PROJECT_API_KEY = 'project-key';
};

const lastCall = () => fetchMock.mock.calls.at(-1) as [string, RequestInit];

beforeEach(() => {
  for (const key of Object.keys(mockEnv)) delete mockEnv[key];
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterAll(() => {
  global.fetch = realFetch;
});

describe('projectConfig', () => {
  it('is null until both the project id and the key are set', async () => {
    await expect(projectConfig()).resolves.toBeNull();
    mockEnv.AISENSY_PROJECT_ID = PROJECT_ID;
    await expect(projectConfig()).resolves.toBeNull();
    mockEnv.AISENSY_PROJECT_API_KEY = '   ';
    await expect(projectConfig()).resolves.toBeNull();
    await expect(isProjectApiConfigured()).resolves.toBe(false);
  });

  it('trims the values and falls back to AiSensy’s own host', async () => {
    mockEnv.AISENSY_PROJECT_ID = ` ${PROJECT_ID} `;
    mockEnv.AISENSY_PROJECT_API_KEY = ' project-key ';

    await expect(projectConfig()).resolves.toEqual({
      projectId: PROJECT_ID,
      key: 'project-key',
      baseUrl: 'https://apis.aisensy.com',
    });
    await expect(isProjectApiConfigured()).resolves.toBe(true);
  });

  it('takes a configured host without its trailing slash', async () => {
    configure();
    mockEnv.AISENSY_PROJECT_API_BASE_URL = 'https://aisensy.example.test/';

    expect((await projectConfig())?.baseUrl).toBe('https://aisensy.example.test');
  });
});

describe('every request', () => {
  it('refuses to call out without credentials', async () => {
    await expect(createCampaign('tpl', 'camp')).rejects.toMatchObject({
      message: 'Add the AiSensy Project ID and Project API Key in the Tech portal',
      extensions: { code: 'BAD_REQUEST' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a project NAME where the 24-hex id belongs', async () => {
    mockEnv.AISENSY_PROJECT_ID = 'Duncit Production';
    mockEnv.AISENSY_PROJECT_API_KEY = 'project-key';

    await expect(listCampaigns()).rejects.toThrow(/must be the 24-character id/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('names the verb, the URL and AiSensy’s answer when it refuses', async () => {
    configure();
    fetchMock.mockResolvedValue(reply('Not Found', 404));

    await expect(createCampaign('tpl', 'camp')).rejects.toMatchObject({
      message: `AiSensy Project API: POST ${BASE}/campaign/api → HTTP 404 Not Found`,
      extensions: { code: 'BAD_GATEWAY' },
    });
  });

  it('reads a refused GET as a GET', async () => {
    configure();
    fetchMock.mockResolvedValue(reply('nope', 500));

    await expect(listTemplates()).rejects.toThrow(
      `AiSensy Project API: GET ${BASE}/wa_template/?limit=100 → HTTP 500 nope`
    );
  });

  it('refuses a body that is not JSON', async () => {
    configure();
    fetchMock.mockResolvedValue(reply('<html>gateway</html>'));

    await expect(createCampaign('tpl', 'camp')).rejects.toThrow(
      'AiSensy Project API returned a non-JSON body for campaign/api'
    );
  });
});

describe('createCampaign', () => {
  it('POSTs the binding with the project password header and reads AiSensy’s row', async () => {
    configure();
    fetchMock.mockResolvedValue(reply({ campaignName: 'welcome', status: 'ACTIVE', templateName: 'welcome_v2' }));

    const created = await createCampaign('welcome_v2', 'welcome');

    expect(created).toEqual({ name: 'welcome', status: 'ACTIVE', template_name: 'welcome_v2' });
    const [url, init] = lastCall();
    expect(url).toBe(`${BASE}/campaign/api`);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      Accept: 'application/json',
      'X-AiSensy-Project-API-Pwd': 'project-key',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init.body))).toEqual({ template_name: 'welcome_v2', campaign_name: 'welcome' });
  });

  it('falls back to what was asked for when AiSensy answers with an empty row', async () => {
    configure();
    fetchMock.mockResolvedValue(reply({}));

    await expect(createCampaign('tpl', 'camp')).resolves.toEqual({
      name: 'camp',
      status: 'LIVE',
      template_name: 'tpl',
    });
  });
});

describe('deleteTemplate', () => {
  it('sends a bodyless DELETE to the encoded template id', async () => {
    configure();
    fetchMock.mockResolvedValue(reply({ success: true }));

    await expect(deleteTemplate('id/with space')).resolves.toBe(true);
    const [url, init] = lastCall();
    expect(url).toBe(`${BASE}/wa_template/id%2Fwith%20space`);
    expect(init.method).toBe('DELETE');
    expect(init.body).toBeUndefined();
    expect(init.headers).not.toHaveProperty('Content-Type');
  });
});

describe('bracketedSample', () => {
  const body = 'Hi {{1}}, your pod {{2}} starts at {{3}}.';

  it('wraps each example the finished sentence carries', () => {
    expect(bracketedSample(body, 'Hi Meera, your pod Jazz Night starts at 7 PM.')).toBe(
      'Hi [Meera], your pod [Jazz Night] starts at [7 PM].'
    );
  });

  it('keeps an example that is already bracketed', () => {
    expect(bracketedSample('Hi {{1}}!', 'Hi [Meera]!')).toBe('Hi [Meera]!');
  });

  it('refuses a sample that does not follow the body', () => {
    expect(bracketedSample(body, 'Hello Meera, your pod Jazz starts at 7.')).toBeNull();
    expect(bracketedSample(body, 'Hi Meera, the pod Jazz starts at 7.')).toBeNull();
    expect(bracketedSample(body, 'Hi Meera, your pod Jazz starts at 7!')).toBeNull();
  });

  it('refuses an example left blank', () => {
    expect(bracketedSample('Hi {{1}}, welcome', 'Hi  , welcome')).toBeNull();
  });

  it('answers a body without placeholders with the body itself', () => {
    expect(bracketedSample('Thanks for joining', 'Thanks for joining')).toBe('Thanks for joining');
  });
});

describe('createTemplate', () => {
  const input = {
    name: 'pod_reminder_v3',
    category: 'UTILITY',
    language: 'en',
    type: 'TEXT',
    body: 'Hi {{1}}',
    sample: 'Hi Meera',
  };

  it('refuses a sample AiSensy would reject before calling it', async () => {
    configure();

    await expect(createTemplate({ ...input, sample: 'Hello Meera' })).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits a text template with its header and footer, and reads the verdict', async () => {
    configure();
    fetchMock.mockResolvedValue(
      reply({ name: 'pod_reminder_v3', status: 'REJECTED', rejected_reason: 'INVALID_FORMAT' })
    );

    const result = await createTemplate({ ...input, headerText: 'Reminder', footerText: 'Team Duncit' });

    expect(result).toEqual({ name: 'pod_reminder_v3', status: 'REJECTED', reason: 'INVALID_FORMAT' });
    const [url, init] = lastCall();
    expect(url).toBe(`${BASE}/wa_template/`);
    expect(JSON.parse(String(init.body))).toEqual({
      label: 'pod_reminder_v3',
      name: 'pod_reminder_v3',
      category: 'UTILITY',
      language: 'en',
      type: 'TEXT',
      text: 'Hi {{1}}',
      sample_text: 'Hi [Meera]',
      header_text: 'Reminder',
      header_type: 'TEXT',
      footer_text: 'Team Duncit',
    });
  });

  it('declares a media header through its type, and reads a pending answer', async () => {
    configure();
    fetchMock.mockResolvedValue(reply({}));

    const result = await createTemplate({ ...input, type: 'IMAGE' });

    expect(result).toEqual({ name: 'pod_reminder_v3', status: 'PENDING', reason: '' });
    const payload = JSON.parse(String(lastCall()[1].body));
    expect(payload.header_type).toBe('IMAGE');
    expect(payload).not.toHaveProperty('header_text');
    expect(payload).not.toHaveProperty('footer_text');
  });

  it('sends no header type for a plain text template', async () => {
    configure();
    fetchMock.mockResolvedValue(reply({ templateName: 'pod_reminder_v3' }));

    await createTemplate(input);

    expect(JSON.parse(String(lastCall()[1].body))).not.toHaveProperty('header_type');
  });
});

describe('listCampaigns', () => {
  const page = (from: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ _id: `c${from + i}`, name: `campaign_${from + i}` }));

  it('walks every page until a short one, asking for the next skip each time', async () => {
    configure();
    fetchMock
      .mockResolvedValueOnce(reply({ data: { campaigns: page(0, 100) } }))
      .mockResolvedValueOnce(reply({ data: { campaigns: page(100, 3) } }));

    const rows = await listCampaigns();

    expect(rows).toHaveLength(103);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1].body))).toEqual({
      skip: 100,
      limit: 100,
      campaignType: 'ALL',
    });
  });

  it('stops when an endpoint that ignores skip answers page one again', async () => {
    configure();
    fetchMock.mockResolvedValue(reply(page(0, 100)));

    const rows = await listCampaigns();

    expect(rows).toHaveLength(100);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('reads the template and media off the campaign’s message payload, or its flat fields', async () => {
    configure();
    fetchMock.mockResolvedValue(
      reply({
        campaigns: [
          {
            _id: 'c1',
            name: 'welcome',
            status: 'LIVE',
            type: 'API',
            message_payload: {
              template: { name: 'welcome_v2' },
              media: { url: ' https://cdn.example.com/w.jpg ', filename: 'w.jpg' },
            },
          },
          { id: 'c2', campaignName: 'promo', state: 'STOPPED', templateName: 'promo_tpl', campaignType: 'BROADCAST' },
        ],
      })
    );

    await expect(listCampaigns()).resolves.toEqual([
      {
        id: 'c1',
        name: 'welcome',
        status: 'LIVE',
        template_name: 'welcome_v2',
        type: 'API',
        media_url: 'https://cdn.example.com/w.jpg',
        media_filename: 'w.jpg',
        template: null,
      },
      { id: 'c2', name: 'promo', status: 'STOPPED', template_name: 'promo_tpl', type: 'BROADCAST', media_url: '', media_filename: '', template: null },
    ]);
  });

  it('reads a payload with no array near the top as no campaigns', async () => {
    configure();
    fetchMock.mockResolvedValue(reply({ a: { b: { c: [{ name: 'too deep' }] } } }));

    await expect(listCampaigns()).resolves.toEqual([]);
  });
});

describe('listTemplates', () => {
  it('GETs the template list with the documented trailing slash and page size', async () => {
    configure();
    fetchMock.mockResolvedValue(reply([]));

    await listTemplates();

    const [url, init] = lastCall();
    expect(url).toBe(`${BASE}/wa_template/?limit=100`);
    expect(init.method).toBeUndefined();
    expect(init.headers).toEqual({ Accept: 'application/json', 'X-AiSensy-Project-API-Pwd': 'project-key' });
  });

  it('reads a Project API row: header kind from `type`, buttons cut off the body', async () => {
    configure();
    fetchMock.mockResolvedValue(
      reply([
        {
          _id: 't1',
          name: 'welcome',
          status: 'APPROVED',
          category: 'UTILITY',
          language: 'en',
          text: 'Hi {{1}} | [Visit,https://duncit.example/{{2}}] | [Call,+919000000000]',
          type: 'IMAGE',
          total_parameters: 2,
          call_to_action: [
            { type: 'URL', button_title: 'Visit', button_value: 'https://duncit.example/{{2}}' },
            { type: 'Phone Number', button_title: 'Call', button_value: '+919000000000' },
          ],
          quick_replies: ['Stop', ''],
          footerText: 'Team Duncit',
        },
      ])
    );

    const [row] = await listTemplates();

    expect(row).toEqual({
      id: 't1',
      name: 'welcome',
      status: 'APPROVED',
      category: 'UTILITY',
      language: 'en',
      body: 'Hi {{1}}',
      // The body's own {{n}} wins: the declared 2 counts the link's {{2}}.
      param_count: 1,
      header: '',
      header_format: 'IMAGE',
      needs_media: true,
      footer: 'Team Duncit',
      buttons: ['Visit', 'Call', 'Stop'],
      cta_buttons: [
        { type: 'URL', text: 'Visit', url: 'https://duncit.example/{{2}}', url_param: 2 },
        { type: 'PHONE_NUMBER', text: 'Call', url: '', url_param: 0 },
      ],
      rejected_reason: '',
      quality: '',
    });
  });

  it('carries Meta’s rejection reason and quality rating under whichever name AiSensy uses', async () => {
    configure();
    fetchMock.mockResolvedValue(
      reply([
        { _id: 'a', name: 'a', language: 'en', status: 'REJECTED', rejected_reason: ' INVALID_FORMAT ', quality_score: 'RED' },
        { _id: 'b', name: 'b', language: 'en', rejectedReason: 'TAG_CONTENT_MISMATCH', qualityScore: 'YELLOW' },
        { _id: 'c', name: 'c', language: 'en', rejection_reason: 'SCAM', quality_rating: 'GREEN' },
        { _id: 'd', name: 'd', language: 'en', quality: 'UNKNOWN' },
        { _id: 'e', name: 'e', language: 'en' },
      ])
    );

    const rows = await listTemplates();

    expect(rows.map(({ rejected_reason, quality }) => [rejected_reason, quality])).toEqual([
      ['INVALID_FORMAT', 'RED'],
      ['TAG_CONTENT_MISMATCH', 'YELLOW'],
      ['SCAM', 'GREEN'],
      ['', 'UNKNOWN'],
      ['', ''],
    ]);
  });

  it('reads a Meta-shaped row off its components', async () => {
    configure();
    fetchMock.mockResolvedValue(
      reply({
        templates: [
          {
            id: 't2',
            elementName: 'promo',
            status: 'PENDING',
            languageCode: 'hi',
            components: [
              { type: 'HEADER', format: 'text', text: 'Big news' },
              { type: 'BODY', text: 'Deal {{1}} for {{2}}' },
              { type: 'FOOTER', text: 'Reply STOP' },
              {
                type: 'BUTTONS',
                buttons: [
                  { type: 'url', text: 'Shop', url: 'https://shop.example/{{1}}' },
                  { type: 'QUICK_REPLY', text: '' },
                ],
              },
            ],
          },
        ],
      })
    );

    const [row] = await listTemplates();

    expect(row).toMatchObject({
      id: 't2',
      name: 'promo',
      language: 'hi',
      body: 'Deal {{1}} for {{2}}',
      param_count: 2,
      header: 'Big news',
      header_format: 'TEXT',
      needs_media: false,
      footer: 'Reply STOP',
      buttons: ['Shop'],
      cta_buttons: [{ type: 'URL', text: 'Shop', url: 'https://shop.example/{{1}}', url_param: 1 }],
    });
  });

  it('falls back to the declared count, and reads a text header and an absent one', async () => {
    configure();
    fetchMock.mockResolvedValue(
      reply([
        { name: 'declared', language: 'en', total_parameters: 3, header_text: 'Hello' },
        { name: 'nothing', language: 'en', total_parameters: 'many' },
        { name: 'bracketed', language: 'en', body: 'Pick [one]' },
      ])
    );

    const [declared, nothing, bracketed] = await listTemplates();

    expect(declared).toMatchObject({ param_count: 3, header: 'Hello', header_format: 'TEXT' });
    expect(nothing).toMatchObject({ param_count: 0, header: '', header_format: '', needs_media: false });
    // A bracket that is not a `| [title,value]` button stays in the body.
    expect(bracketed.body).toBe('Pick [one]');
  });

  it('reads the header, footer and buttons a template carries as AiSensy writes them now', async () => {
    configure();
    const url = { type: 'URL', button_title: 'Join', button_value: 'https://duncit.com/w/{{1}}' };
    fetchMock.mockResolvedValue(
      reply([
        { name: 'all', language: 'en', text: 'Hi', header: { type: 'TEXT', text: ' Big match ' }, footer: ' Team Duncit ', call_to_action: [], buttons: [url] },
        { name: 'plain', language: 'en', text: 'Hi', header: null, footer: null, buttons: null },
        { name: 'both', language: 'en', text: 'Hi', call_to_action: [url], buttons: [url, { ...url, button_title: 'Again' }] },
      ])
    );

    const [all, plain, both] = await listTemplates();

    expect(all).toMatchObject({ header: 'Big match', header_format: 'TEXT', footer: 'Team Duncit', buttons: ['Join'] });
    expect(all.cta_buttons).toEqual([{ type: 'URL', text: 'Join', url: 'https://duncit.com/w/{{1}}', url_param: 1 }]);
    expect(plain).toMatchObject({ header: '', footer: '', cta_buttons: [] });
    expect(both.cta_buttons.map((button) => button.text)).toEqual(['Join']);
  });

  it('keeps one template per language when rows carry no id', async () => {
    configure();
    fetchMock.mockResolvedValue(
      reply([
        { name: 'welcome', language: 'en' },
        { name: 'welcome', language: 'hi' },
      ])
    );

    const rows = await listTemplates();

    expect(rows.map((row) => row.language)).toEqual(['en', 'hi']);
  });
});

describe('reading every page', () => {
  const rows = (from: number, count: number) => Array.from({ length: count }, (_, i) => ({ _id: `r${from + i}` }));
  const keyOf = (row: Record<string, unknown>) => String(row._id);

  it('asks for each page after the cursor AiSensy handed over, or after the last row it answered', async () => {
    const page = jest
      .fn()
      .mockResolvedValueOnce({ data: rows(0, 100), paging: { cursors: { after: ' c1 ' } } })
      .mockResolvedValueOnce({ data: rows(100, 100), paging: { cursors: { after: 'c1' } } })
      .mockResolvedValueOnce({ data: rows(200, 5) });

    const result = await listAllDetailed(page, keyOf);

    expect(result).toEqual({ rows: rows(0, 205), truncated: false });
    expect(page.mock.calls.map(([cursor]) => cursor)).toEqual([
      { skip: 0, page: 1, after: '' },
      { skip: 100, page: 2, after: 'c1' },
      // The same cursor again is no cursor at all: the walk goes on from the last row read.
      { skip: 200, page: 3, after: 'r199' },
    ]);
  });

  it('says the list is cut short when a full page brings nothing new and no way to the next', async () => {
    const page = jest.fn().mockResolvedValue({ data: rows(0, 100) });

    await expect(listAllDetailed(page, keyOf)).resolves.toEqual({ rows: rows(0, 100), truncated: true });
    expect(page).toHaveBeenCalledTimes(2);
  });

  it('says it is cut short when AiSensy repeats the cursor it was just given', async () => {
    const page = jest
      .fn()
      .mockResolvedValueOnce({ data: rows(0, 100), paging: { cursors: { after: 'c1' } } })
      .mockResolvedValueOnce({ data: rows(0, 100), paging: { cursors: { after: 'c1' } } });

    await expect(listAllDetailed(page, keyOf)).resolves.toEqual({ rows: rows(0, 100), truncated: true });
  });

  it('stops without calling it short when a page of repeats points somewhere new', async () => {
    const page = jest
      .fn()
      .mockResolvedValueOnce({ data: rows(0, 100) })
      .mockResolvedValueOnce({ data: rows(0, 100), paging: { cursors: { after: 'c9' } } });

    await expect(listAllDetailed(page, keyOf)).resolves.toEqual({ rows: rows(0, 100), truncated: false });
    expect(page).toHaveBeenCalledTimes(2);
  });

  it('gives up at the page backstop and says the list may be incomplete', async () => {
    let from = 0;
    const page = jest.fn(() => {
      from += 100;
      return Promise.resolve(rows(from, 100));
    });

    const result = await listAllDetailed(page, keyOf);

    expect(page).toHaveBeenCalledTimes(20);
    expect(result.rows).toHaveLength(2000);
    expect(result.truncated).toBe(true);
  });

  it('reads AiSensy’s next cursor only when it is text', () => {
    expect(nextCursorOf({ paging: { cursors: { after: ' abc ' } } })).toBe('abc');
    expect(nextCursorOf({ paging: { cursors: { after: 42 } } })).toBe('');
    expect(nextCursorOf({ paging: {} })).toBe('');
    expect(nextCursorOf([])).toBe('');
    expect(nextCursorOf(null)).toBe('');
  });

  it('builds the template page path with the cursor only when there is one', () => {
    expect(templatesPagePath({ skip: 200, page: 3, after: '' })).toBe('wa_template/?limit=100');
    expect(templatesPagePath({ skip: 100, page: 2, after: 'c 1&x' })).toBe('wa_template/?limit=100&after=c+1%26x');
  });

  it('tells the template reader when AiSensy cut the list short, having asked its campaigns too', async () => {
    configure();
    const full = Array.from({ length: 100 }, (_, i) => ({ _id: `t${i}`, name: `t${i}`, language: 'en' }));
    fetchMock.mockResolvedValue(reply(full));

    const { templates, truncated } = await listTemplatesDetailed();

    expect(templates).toHaveLength(100);
    expect(truncated).toBe(true);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${BASE}/wa_template/?limit=100`,
      `${BASE}/wa_template/?limit=100&after=t99`,
      // A full page of campaigns is asked past too.
      `${BASE}/campaigns`,
      `${BASE}/campaigns`,
    ]);
  });

  it('adds the templates a cut list left out from the campaigns that send them, once each, the list’s own copy winning', async () => {
    configure();
    const full = Array.from({ length: 100 }, (_, i) => ({ _id: `t${i}`, name: `t${i}`, language: 'en', text: 'From the list' }));
    const invite = { id: 'new1', name: 'cricket_invite', status: 'APPROVED', category: 'MARKETING', language: 'en', text: 'Hey {{1}}!', footer: 'Reply STOP' };
    const campaign = (name: string, template: unknown) => ({ id: name, name, message_payload: { template } });
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/campaigns')
        ? reply([
            campaign('c1', invite),
            campaign('c2', { ...invite, text: 'An older wording' }),
            campaign('c3', { ...invite, id: 'new2', language: 'hi' }),
            campaign('c4', { name: 't5', language: 'en', text: 'From a campaign' }),
            campaign('c5', { name: 'only_named' }),
            { id: 'c6', name: 'c6' },
          ])
        : reply(full)
    );

    const { templates, truncated } = await listTemplatesDetailed();

    expect(truncated).toBe(true);
    expect(templates).toHaveLength(102);
    expect(templates.slice(100)).toMatchObject([
      { id: 'new1', name: 'cricket_invite', language: 'en', category: 'MARKETING', body: 'Hey {{1}}!', param_count: 1, footer: 'Reply STOP' },
      { id: 'new2', name: 'cricket_invite', language: 'hi' },
    ]);
    expect(templates.find((template) => template.name === 't5')?.body).toBe('From the list');
  });

  it('is still a list when the campaigns cannot be read', async () => {
    configure();
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const full = Array.from({ length: 100 }, (_, i) => ({ _id: `t${i}`, name: `t${i}`, language: 'en' }));
    fetchMock.mockImplementation(async (url: string) => (url.endsWith('/campaigns') ? reply('nope', 500) : reply(full)));

    const { templates, truncated } = await listTemplatesDetailed();

    expect([templates.length, truncated]).toEqual([100, true]);
    expect(warn).toHaveBeenCalledWith('aisensy', 'templatesOfCampaigns', { error: expect.objectContaining({ message: expect.stringContaining('HTTP 500') }) });
    warn.mockRestore();
  });

  it('reads a page whose rows carry no id as the end of the way', async () => {
    const page = jest.fn().mockResolvedValue({ data: Array.from({ length: 100 }, (_, i) => ({ name: `n${i}` })) });
    await expect(listAllDetailed(page, (row) => String(row.name))).resolves.toMatchObject({ truncated: true });
    expect(page.mock.calls.map(([cursor]) => cursor.after)).toEqual(['', '']);
  });

  it('follows a template cursor to the second page and calls the list complete', async () => {
    configure();
    const full = Array.from({ length: 100 }, (_, i) => ({ _id: `t${i}`, name: `t${i}`, language: 'en' }));
    fetchMock
      .mockResolvedValueOnce(reply({ data: full, paging: { cursors: { after: 'next1' } } }))
      .mockResolvedValueOnce(reply({ data: [{ _id: 'last', name: 'last', language: 'hi' }] }));

    const { templates, truncated } = await listTemplatesDetailed();

    expect(templates.map((template) => template.id).slice(-2)).toEqual(['t99', 'last']);
    expect(truncated).toBe(false);
    expect(fetchMock.mock.calls[1][0]).toBe(`${BASE}/wa_template/?limit=100&after=next1`);
  });
});

describe('needsMedia', () => {
  it.each([
    ['IMAGE', true],
    ['video', true],
    ['FILE', true],
    ['document', true],
    ['TEXT', false],
    ['', false],
  ])('%s → %s', (format, expected) => {
    expect(needsMedia(format)).toBe(expected);
  });
});

describe('a second AiSensy number (account)', () => {
  const SECOND_ID = 'b2c3d4e5f6a1b2c3d4e5f6a1';
  const SECOND_BASE = `https://apis.aisensy.com/project-apis/v1/project/${SECOND_ID}`;
  let findOne: jest.SpyInstance;

  /** The number's stored row, as findOne(...).lean() answers it. Keys here are unsealed, so openToken returns them as written. */
  const storedRow = (row: Record<string, unknown> | null) => {
    findOne.mockReturnValue({ lean: jest.fn().mockResolvedValue(row) } as never);
  };

  beforeEach(() => {
    findOne = jest.spyOn(AisensyAccountModel, 'findOne');
  });
  afterEach(() => findOne.mockRestore());

  it('reads the number’s own project id and key, on the shared host', async () => {
    configure();
    mockEnv.AISENSY_PROJECT_API_BASE_URL = 'https://aisensy.example.test/';
    storedRow({ key: 'second', project_id: SECOND_ID, project_api_key: 'second-key', api_key: '' });

    await expect(projectConfig('second')).resolves.toEqual({
      projectId: SECOND_ID,
      key: 'second-key',
      baseUrl: 'https://aisensy.example.test',
    });
    expect(findOne).toHaveBeenCalledWith({ key: 'second' });
  });

  it('is not configured when the number has no project key, whatever the main number has', async () => {
    configure();
    storedRow({ key: 'second', project_id: SECOND_ID, project_api_key: '', api_key: 'campaign-key' });

    await expect(projectConfig('second')).resolves.toBeNull();
    await expect(isProjectApiConfigured('second')).resolves.toBe(false);
    await expect(isProjectApiConfigured()).resolves.toBe(true);
  });

  it('treats `default` as the Tech-portal number without reading any row', async () => {
    configure();

    await expect(projectConfig('default')).resolves.toMatchObject({ projectId: PROJECT_ID, key: 'project-key' });
    expect(findOne).not.toHaveBeenCalled();
  });

  it('refuses a number that does not exist before calling out', async () => {
    storedRow(null);

    await expect(listCampaigns('gone')).rejects.toMatchObject({
      message: 'That AiSensy number does not exist',
      extensions: { code: 'NOT_FOUND' },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a number whose stored project id is not the 24-hex id', async () => {
    storedRow({ key: 'second', project_id: 'Sales project', project_api_key: 'second-key' });

    await expect(listTemplates('second')).rejects.toThrow(/must be the 24-character id/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lists campaigns as the number: its project in the URL, its key in the header', async () => {
    configure();
    storedRow({ key: 'second', project_id: SECOND_ID, project_api_key: 'second-key' });
    fetchMock.mockResolvedValue(reply({ campaigns: [{ _id: 'c1', name: 'sales_welcome' }] }));

    const rows = await listCampaigns('second');

    expect(rows.map((row) => row.name)).toEqual(['sales_welcome']);
    const [url, init] = lastCall();
    expect(url).toBe(`${SECOND_BASE}/campaigns`);
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-AiSensy-Project-API-Pwd']).toBe('second-key');
  });

  it('lists templates as the number', async () => {
    configure();
    storedRow({ key: 'second', project_id: SECOND_ID, project_api_key: 'second-key' });
    fetchMock.mockResolvedValue(reply([]));

    await expect(listTemplates('second')).resolves.toEqual([]);

    const [url, init] = lastCall();
    expect(url).toBe(`${SECOND_BASE}/wa_template/?limit=100`);
    expect(init.headers).toEqual({ Accept: 'application/json', 'X-AiSensy-Project-API-Pwd': 'second-key' });
  });
});
