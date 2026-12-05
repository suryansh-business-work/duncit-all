/**
 * What a log row is about: the stable operation name each AiSensy call is
 * filed under, the path kept without its query string, and the ids a reader
 * searches by — taken from wherever AiSensy put them.
 */
import { CAMPAIGN_SEND, messageIdOf, projectIds, projectOperation, urlPath, webhookIds } from '../../aisensy.logs.ops';

describe('projectOperation', () => {
  it.each([
    ['GET', '', 'project.get'],
    ['POST', 'campaigns', 'campaign.list'],
    ['POST', 'campaign/api', 'campaign.create'],
    ['GET', 'campaign/audience/c1?category=READ&limit=1000', 'campaign.audience'],
    ['POST', 'campaign/analytics/c1', 'campaign.analytics'],
    ['GET', 'wa_template/?limit=100&skip=0', 'template.list'],
    ['POST', 'wa_template/', 'template.create'],
    ['DELETE', 'wa_template/t1', 'template.delete'],
    ['POST', 'messages', 'message.send'],
  ])('names %s %s as %s', (method, path, operation) => {
    expect(projectOperation(method, path)).toBe(operation);
  });

  it('names a call it does not know by its verb, and needs an id after a prefix path', () => {
    expect(projectOperation('PATCH', 'contacts')).toBe('project.patch');
    expect(projectOperation('DELETE', 'wa_template/')).toBe('project.delete');
    expect(projectOperation('GET', 'campaign/audience/')).toBe('project.get');
  });

  it('has its own name for the campaign-key send', () => {
    expect(CAMPAIGN_SEND).toBe('campaign.send');
  });
});

describe('urlPath', () => {
  it('keeps the path and drops the host and any query string', () => {
    expect(urlPath('https://apis.aisensy.com/project-apis/v1/project/p1/wa_template/?limit=100&skip=0')).toBe(
      '/project-apis/v1/project/p1/wa_template/'
    );
    expect(urlPath('https://backend.aisensy.com/campaign/t1/api/v2')).toBe('/campaign/t1/api/v2');
  });

  it('still drops the query string of an address that is not a full URL', () => {
    expect(urlPath('campaign/audience/c1?startDate=x')).toBe('campaign/audience/c1');
  });
});

describe('messageIdOf', () => {
  it('reads the id out of each answer shape', () => {
    expect(messageIdOf({ messages: [{ id: 'wamid.1' }] })).toBe('wamid.1');
    expect(messageIdOf({ data: { messages: [{ id: 'wamid.2' }] } })).toBe('wamid.2');
    expect(messageIdOf({ id: 'wamid.3' })).toBe('wamid.3');
  });

  it('is empty without a string id', () => {
    expect(messageIdOf(null)).toBe('');
    expect(messageIdOf([{ id: 'x' }])).toBe('');
    expect(messageIdOf({ messages: [{ id: 5 }] })).toBe('');
  });
});

describe('projectIds', () => {
  it('reads a campaign id off an audience or analytics path, decoded', () => {
    expect(projectIds('campaign.audience', 'campaign/audience/c%201?limit=1', undefined, null)).toEqual({
      campaign_id: 'c 1', campaign_name: '', template_id: '', template_name: '', message_id: '',
    });
    expect(projectIds('campaign.analytics', 'campaign/analytics/c2', { startDate: 'x' }, null).campaign_id).toBe('c2');
  });

  it('keeps a path id that is not valid percent-encoding as written', () => {
    expect(projectIds('campaign.audience', 'campaign/audience/%E0%A4%A', undefined, null).campaign_id).toBe('%E0%A4%A');
  });

  it('reads the template and campaign names off a create', () => {
    expect(projectIds('template.create', 'wa_template/', { name: 'welcome_v2', text: 'Hi' }, {})).toMatchObject({
      template_name: 'welcome_v2', campaign_name: '',
    });
    expect(projectIds('campaign.create', 'campaign/api', { template_name: 'welcome_v2', campaign_name: 'welcome' }, {})).toMatchObject({
      template_name: 'welcome_v2', campaign_name: 'welcome',
    });
  });

  it('does not read a list body name as a template name', () => {
    expect(projectIds('campaign.list', 'campaigns', { name: 'x', skip: 0 }, {}).template_name).toBe('');
  });

  it('keeps the template id of a delete, and the message id of a session send', () => {
    expect(projectIds('template.delete', 'wa_template/t%2F1', undefined, true).template_id).toBe('t/1');
    expect(projectIds('message.send', 'messages', { to: '919876543210' }, { messages: [{ id: 'wamid.9' }] }).message_id).toBe('wamid.9');
    expect(projectIds('template.list', 'wa_template/?limit=100', undefined, { messages: [{ id: 'x' }] }).message_id).toBe('');
  });
});

describe('webhookIds', () => {
  it("reads Meta's own message id off an incoming message or a status", () => {
    const message = { entry: [{ id: 'waba-1', changes: [{ value: { messages: [{ id: 'wamid.in' }] } }] }] };
    const status = { entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.st', status: 'delivered' }] } }] }] };
    expect(webhookIds(message)).toEqual({ message_id: 'wamid.in', campaign_id: '' });
    expect(webhookIds(status).message_id).toBe('wamid.st');
  });

  it("finds AiSensy's own id fields wherever they are nested", () => {
    expect(webhookIds({ topic: 'message.status.updated', data: { messageId: 'm1', campaign_id: 'c1' } })).toEqual({
      message_id: 'm1', campaign_id: 'c1',
    });
    expect(webhookIds({ events: [{ payload: { submitted_message_id: 'm2', campaignId: 7 } }] })).toEqual({
      message_id: 'm2', campaign_id: '7',
    });
  });

  it('gives up past four levels, and on a Meta shape with nothing in it', () => {
    expect(webhookIds({ a: { b: { c: { d: { e: { messageId: 'deep' } } } } } }).message_id).toBe('');
    expect(webhookIds({ entry: [{ changes: [{ value: { messages: [] } }] }] }).message_id).toBe('');
    expect(webhookIds({ entry: [{ changes: [{ value: {} }] }] }).message_id).toBe('');
    expect(webhookIds({ entry: [{ changes: [{ value: 'x' }] }] }).message_id).toBe('');
    expect(webhookIds({ entry: [{ changes: 'x' }] }).message_id).toBe('');
    expect(webhookIds({ entry: 'x', list: [[[[[{ messageId: 'too deep' }]]]]] }).message_id).toBe('');
  });

  it('is empty for anything that is not an object', () => {
    expect(webhookIds(null)).toEqual({ message_id: '', campaign_id: '' });
    expect(webhookIds('text')).toEqual({ message_id: '', campaign_id: '' });
    expect(webhookIds([{ messageId: 'm' }])).toEqual({ message_id: '', campaign_id: '' });
  });
});
