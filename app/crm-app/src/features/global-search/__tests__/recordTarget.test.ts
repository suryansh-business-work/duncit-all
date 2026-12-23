import { recordTarget } from '../recordTarget';

const hit = (path: string, portal = 'crm') => ({
  portal,
  path,
  url: `https://example.test${path}`,
});

describe('recordTarget', () => {
  it.each([
    ['/venue-leads/abc123/view', 'VENUE_LEAD'],
    ['/host-leads/abc123/view', 'HOST_LEAD'],
    ['/ecomm-leads/abc123/view', 'ECOMM_LEAD'],
    ['/creator-leads/abc123/view', 'CREATOR_LEAD'],
    ['/community-leads/abc123/view', 'COMMUNITY_LEAD'],
  ])('opens %s as that kind of lead in the app', (path, kind) => {
    expect(recordTarget(hit(path))).toEqual({ type: 'lead', kind, id: 'abc123' });
  });

  it('reads an id that was URL-encoded', () => {
    expect(recordTarget(hit('/venue-leads/a%20b/view'))).toEqual({
      type: 'lead',
      kind: 'VENUE_LEAD',
      id: 'a b',
    });
  });

  it('opens an email template, the candidates list and the call prompts in the app', () => {
    expect(recordTarget(hit('/email-templates/t1'))).toEqual({ type: 'emailTemplate', id: 't1' });
    expect(recordTarget(hit('/lead-research'))).toEqual({ type: 'screen', screen: 'LeadResearch' });
    expect(recordTarget(hit('/call-prompts'))).toEqual({ type: 'screen', screen: 'CallPrompts' });
  });

  it.each([
    ['a lead page with no id', '/venue-leads//view'],
    ['a lead page that is not its view', '/venue-leads/abc/edit'],
    ['a lead path with extra segments', '/venue-leads/abc/view/more'],
    ['an unknown lead section', '/pod-leads/abc/view'],
    ['an email template with a sub-page', '/email-templates/t1/settings'],
    ['an email template with no id', '/email-templates'],
    ['an unknown CRM page', '/somewhere-else'],
    ['an empty path', ''],
  ])('sends %s to the portal address instead', (_name, path) => {
    expect(recordTarget(hit(path))).toEqual({ type: 'web', url: `https://example.test${path}` });
  });

  it('never opens a record of another console in the app, even when its path looks like a lead', () => {
    expect(recordTarget(hit('/venue-leads/abc/view', 'admin'))).toEqual({
      type: 'web',
      url: 'https://example.test/venue-leads/abc/view',
    });
  });
});
