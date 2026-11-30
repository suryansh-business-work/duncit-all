import { leadPageUrl, LEAD_PATHS } from '../../leadLinks';
import { CRM_LEAD_ENTITY_TYPES } from '../../crm.constants';

/** Where a lead lives in the CRM portal — what a move's result and the MCP tools link to. */
describe('leadPageUrl', () => {
  const saved = process.env.APP_ENV;
  afterEach(() => {
    if (saved === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = saved;
  });

  it('has a list for every lead type', () => {
    expect(Object.keys(LEAD_PATHS).sort()).toEqual([...CRM_LEAD_ENTITY_TYPES].sort());
  });

  it('points at the lead’s own page on the CRM portal', () => {
    delete process.env.APP_ENV;
    expect(leadPageUrl('HOST_LEAD', 'h1')).toBe('https://crm.duncit.com/host-leads/h1/view');
    expect(leadPageUrl('COMMUNITY_LEAD', 'c1')).toBe('https://crm.duncit.com/community-leads/c1/view');
  });

  it('stays on the staging CRM on staging', () => {
    process.env.APP_ENV = 'staging';
    expect(leadPageUrl('VENUE_LEAD', 'v1')).toBe('https://staging.crm.duncit.com/venue-leads/v1/view');
  });
});
