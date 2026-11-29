import { validate } from 'graphql';
import { resolvers, typeDefsByModule } from '@modules/index';
import { getCatalog, registerCatalogSource } from '../../catalog/catalog';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { instructionsFor, LEAD_RESEARCH_RULE } from '../../server/mcp.server';
import { CURATED_TOOLS } from '../../tools/curated';
import { DIAGNOSTICS, evidenceGaps, PREVIEW_MANY, PREVIEW_ONE, PROFILE_INTELLIGENCE } from '../../tools/crm/lead-intel.tools';
import { LEAD_QUALITY_DETAILS } from '../../tools/crm/lead-search.tools';
import { RECALCULATE_MANY, RECALCULATE_ONE } from '../../tools/crm/lead-scoring.tools';
import { toolContext, type FakeContext } from './fixtures';

/**
 * Lead Quality V2 on MCP: three read-only tools (social intelligence,
 * verification diagnostics with evidence gaps, preview) running the console's
 * own queries as the person, plus deep verification on the existing write tools.
 */

registerCatalogSource({ typeDefsByModule, resolvers });
const { schema } = getCatalog();

const toolNamed = (name: string) => {
  const tool = CURATED_TOOLS.find((each) => each.name === name);
  if (!tool) throw new Error(`${name} is not curated`);
  return tool;
};
let context: FakeContext;

beforeEach(() => {
  context = toolContext({ endpoint: 'crm' });
});

describe('the documents', () => {
  it.each([
    ['social profile intelligence', PROFILE_INTELLIGENCE],
    ['verification diagnostics', DIAGNOSTICS],
    ['one-lead preview', PREVIEW_ONE],
    ['many-lead preview', PREVIEW_MANY],
    ['lead quality details', LEAD_QUALITY_DETAILS],
    ['recalculate one', RECALCULATE_ONE],
    ['recalculate many', RECALCULATE_MANY],
  ])('%s is valid against the served schema', (_name, document) => {
    expect(validate(schema, document)).toEqual([]);
  });
});

describe('get_social_profile_intelligence', () => {
  const tool = toolNamed('get_social_profile_intelligence');

  it('is a read-only marketing tool that reaches Instagram, on the gateway, CRM and Marketing connectors', () => {
    expect(tool).toMatchObject({ category: 'marketing', risk: 'READ', confirm: false, outward: true, listedOn: [GATEWAY_ENDPOINT, 'crm', 'marketing'] });
    expect(tool.description).toContain('never call a profile fake');
    expect(tool.description).toContain('Followers are an audience, not community members');
  });

  it('runs the lookup with the defaults filled in', async () => {
    context.execute.mockResolvedValue({ data: { marketingSocialProfileIntelligence: { username: 'lucknowtheatre', status: 'OK' } } });
    expect(await tool.run(context, { username: '@lucknowtheatre', city: 'Lucknow' })).toEqual({ username: 'lucknowtheatre', status: 'OK' });
    expect(context.execute).toHaveBeenCalledWith(PROFILE_INTELLIGENCE, {
      username: '@lucknowtheatre',
      city: 'Lucknow',
      refresh: false,
      post_filter: 'ALL',
      post_page: 1,
      post_page_size: 10,
    });
  });

  it.each([
    ['no username', {}],
    ['a page size over 50', { username: 'x', post_page_size: 51 }],
    ['an unknown filter', { username: 'x', post_filter: 'MINE' }],
    ['a field it does not take', { username: 'x', token: 'abc' }],
  ])('refuses %s before calling the API', async (_case, args) => {
    await expect(tool.run(context, args)).rejects.toMatchObject({ code: 'INVALID_ARGUMENTS' });
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('get_lead_verification_diagnostics', () => {
  const tool = toolNamed('get_lead_verification_diagnostics');
  const data = {
    lead_id: 'l1',
    lead_name: 'Lucknow Theatre',
    stale: false,
    completeness_pct: 43,
    intel_checked_at: '2026-11-29T07:00:00.000Z',
    diagnostics: [{ code: 'RATE_LIMITED', message: 'Meta is limiting…', retryable: true }],
    findings: [
      { signal: 'OWN_EVENTS', status: 'FOUND', summary: '3 of the last 25 posts announce own events.', source_urls: ['https://www.instagram.com/reel/a/'], related_checks: ['INSTAGRAM_EVENT_POSTS'] },
      { signal: 'BOOKING_LINK', status: 'NOT_FOUND', summary: 'No booking link.', source_urls: [], related_checks: ['INSTAGRAM_BOOKING_LINK'] },
    ],
    result: {
      score: 50,
      potential_score: 100,
      qualification: 'PENDING_VERIFICATION',
      gates: [{ name: 'Verified Admin Contact', state: 'PENDING' }],
      criteria: [
        {
          items: [
            { key: 'past_events', name: 'Previous Events / Meetups', points: 10, status: 'PENDING', mandatory: false, auto_check: 'INSTAGRAM_EVENT_POSTS', guidance: '' },
            { key: 'admin_contact.phone', name: 'Admin phone', points: 8, status: 'PENDING', mandatory: false, auto_check: 'NONE', guidance: '' },
            { key: 'target_city', name: 'Target-City Verification', points: 10, status: 'VERIFIED', mandatory: false, auto_check: 'NONE', guidance: '' },
          ],
        },
      ],
    },
    evidence: [
      { item_key: 'target_city', status: 'VERIFIED', via: 'MCP', source_url: 'https://www.reddit.com/r/lucknow/x', expires_at: null, conflict: 'The automatic check now says FAILED: no post names Lucknow' },
      { item_key: 'recent_activity', status: 'VERIFIED', via: 'SYSTEM', source_url: 'https://www.instagram.com/p/x/', expires_at: '2026-10-01T00:00:00.000Z', conflict: '' },
    ],
  };

  it('is a read-only CRM tool', () => {
    expect(tool).toMatchObject({ category: 'crm', risk: 'READ', confirm: false, listedOn: [GATEWAY_ENDPOINT, 'crm'] });
  });

  it('turns the lead’s quality into diagnostics and evidence gaps', async () => {
    context.execute.mockResolvedValue({ data: { crmLeadQuality: data } });
    const result = (await tool.run(context, { entity_type: 'COMMUNITY_LEAD', lead_id: 'l1' })) as Record<string, unknown>;
    expect(context.execute).toHaveBeenCalledWith(DIAGNOSTICS, { entity_type: 'COMMUNITY_LEAD', lead_id: 'l1' });
    expect(result).toMatchObject({ score: 50, completeness_pct: 43, diagnostics: [{ code: 'RATE_LIMITED' }] });
  });

  it('lists open items with the findings that could support them, out-of-date evidence and conflicts', () => {
    const gaps = evidenceGaps(data, new Date('2026-11-29T00:00:00Z'));
    expect(gaps.open_items.map((item) => item.key)).toEqual(['past_events', 'admin_contact.phone']);
    expect(gaps.open_items[0]?.supporting_findings).toEqual(['3 of the last 25 posts announce own events.']);
    expect(gaps.open_items[1]?.supporting_findings).toEqual([]);
    expect(gaps.out_of_date).toEqual([{ item_key: 'recent_activity', expired_at: '2026-10-01T00:00:00.000Z', source_url: 'https://www.instagram.com/p/x/' }]);
    expect(gaps.conflicts).toEqual([expect.objectContaining({ item_key: 'target_city', by: 'MCP', decision: 'VERIFIED' })]);
    expect(gaps.unchecked_by_model.map((f) => f.signal)).toEqual(['OWN_EVENTS']);
  });

  it('copes with a lead that has never been scored', () => {
    expect(evidenceGaps({ ...data, result: null, findings: null, evidence: [] })).toMatchObject({ open_items: [], out_of_date: [], conflicts: [], unchecked_by_model: [] });
  });
});

describe('preview_lead_quality_recalculation', () => {
  const tool = toolNamed('preview_lead_quality_recalculation');

  it('is read-only (it never saves) and may reach outside for external checks', () => {
    expect(tool).toMatchObject({ category: 'crm', risk: 'READ', confirm: false, outward: true });
  });

  it('previews one lead with the flags it was given', async () => {
    context.execute.mockResolvedValue({ data: { previewCrmLeadQuality: { lead_id: 'l1', score_delta: 10 } } });
    expect(await tool.run(context, { entity_type: 'COMMUNITY_LEAD', lead_id: 'l1', run_external_checks: true, use_draft: true })).toEqual({ lead_id: 'l1', score_delta: 10 });
    expect(context.execute).toHaveBeenCalledWith(PREVIEW_ONE, { entity_type: 'COMMUNITY_LEAD', lead_id: 'l1', external: true, deep: false, use_draft: true });
  });

  it('previews many leads from stored data when no lead is named', async () => {
    context.execute.mockResolvedValue({ data: { previewCrmLeadQualityBulk: { leads_checked: 3 } } });
    expect(await tool.run(context, { entity_type: 'HOST_LEAD', limit: 50 })).toEqual({ leads_checked: 3 });
    expect(context.execute).toHaveBeenCalledWith(PREVIEW_MANY, { entity_type: 'HOST_LEAD', use_draft: false, limit: 50 });
  });

  it('refuses external or deep checks on a many-lead preview, and a limit on a one-lead preview', async () => {
    await expect(tool.run(context, { entity_type: 'HOST_LEAD', deep: true })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(tool.run(context, { entity_type: 'HOST_LEAD', lead_id: 'l1', limit: 5 })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(context.execute).not.toHaveBeenCalled();
  });
});

describe('deep verification on the write tools', () => {
  it('sends deep with a one-lead recheck and a bulk recalculation', async () => {
    context.execute.mockResolvedValue({ data: { recalculateCrmLeadQuality: { skipped_checks: [] } } });
    await toolNamed('calculate_lead_quality_score').run(context, { entity_type: 'COMMUNITY_LEAD', lead_id: 'l1', deep: true });
    expect(context.execute).toHaveBeenCalledWith(RECALCULATE_ONE, { entity_type: 'COMMUNITY_LEAD', lead_id: 'l1', external: false, deep: true });
    context.execute.mockResolvedValue({ data: { recalculateCrmLeadQualityScores: { job_id: 'j1', total: 4 } } });
    await toolNamed('recalculate_lead_scores').run(context, { entity_type: 'COMMUNITY_LEAD', deep: true });
    expect(context.execute).toHaveBeenLastCalledWith(RECALCULATE_MANY, { entity_type: 'COMMUNITY_LEAD', lead_ids: undefined, external: false, deep: true });
  });

  it('tells CRM clients to read diagnostics and preview before reverifying', () => {
    expect(LEAD_RESEARCH_RULE).toContain('get_lead_verification_diagnostics');
    expect(instructionsFor('crm')).toContain('an API diagnostic is never a lead-quality finding');
  });
});
