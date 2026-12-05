/**
 * How the funnel reads the database: the filters it builds from the page's
 * controls, the newest leads up to its cap (saying when it stopped), and their
 * stage history read in chunks from the change log.
 */
const mockLeads: Record<string, unknown[]> = {};
const mockFind = jest.fn();
const mockHistory = jest.fn();

jest.mock('@modules/crm/crm/leadModels', () => {
  const model = (type: string, collectionName: string) => ({
    collection: { collectionName },
    find: (q: object) => {
      mockFind(type, q);
      return { select: () => ({ sort: () => ({ limit: (n: number) => ({ lean: async () => (mockLeads[type] ?? []).slice(0, n) }) }) }) };
    },
  });
  return {
    LEAD_MODELS: {
      VENUE_LEAD: model('VENUE_LEAD', 'venue_leads'),
      HOST_LEAD: model('HOST_LEAD', 'host_leads'),
      ECOMM_LEAD: model('ECOMM_LEAD', 'ecomm_leads'),
      CREATOR_LEAD: model('CREATOR_LEAD', 'creator_leads'),
      COMMUNITY_LEAD: model('COMMUNITY_LEAD', 'community_leads'),
    },
  };
});
jest.mock('@modules/platform/tableChangeLog/tableChangeLog.model', () => ({
  TableChangeLogModel: { find: (q: object) => ({ select: () => ({ lean: () => mockHistory(q) }) }) },
}));
jest.mock('../../leadStage.service', () => {
  const { GraphQLError } = jest.requireActual('graphql');
  return {
    leadStageService: {
      list: async () => [
        { id: 'n', name: 'New', tone: 'INFO', phase: 'MARKETING', outcome: 'OPEN', probability: 10, target_days: null },
        { id: 'w', name: 'Won', tone: 'SUCCESS', phase: 'SALES', outcome: 'WON', probability: 100, target_days: null },
      ],
      stageError: (message: string, code: string, extra: object) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', reason: code, ...extra } }),
    },
  };
});

import { leadFilter, leadFunnelService, MAX_FUNNEL_LEADS } from '../../leadFunnel.service';

const NOW = new Date('2026-12-05T10:00:00Z');

beforeEach(() => {
  for (const key of Object.keys(mockLeads)) delete mockLeads[key];
  mockHistory.mockResolvedValue([]);
});

describe('leadFilter', () => {
  it('reads every lead when nothing is chosen', () => {
    expect(leadFilter({})).toEqual({});
  });

  it('turns the days into the admin’s whole days, the last day included', () => {
    const { created_at } = leadFilter({ from: '2026-11-01', to: '2026-11-30' }) as { created_at: { $gte: Date; $lt: Date } };
    expect(created_at.$lt.getTime() - created_at.$gte.getTime()).toBe(30 * 86_400_000);
    expect(leadFilter({ from: '2026-11-01' })).toEqual({ created_at: { $gte: expect.any(Date) } });
    expect(leadFilter({ to: '2026-11-01' })).toEqual({ created_at: { $lt: expect.any(Date) } });
  });

  it('allows one day, from and to the same', () => {
    expect(() => leadFilter({ from: '2026-11-05', to: '2026-11-05' })).not.toThrow();
  });

  it('refuses a start after the end', () => {
    expect(() => leadFilter({ from: '2026-11-06', to: '2026-11-05' })).toThrow(expect.objectContaining({ message: 'from must be on or before to.', extensions: expect.objectContaining({ reason: 'BAD_DATE', field: 'from' }) }));
  });

  it('refuses a day not written yyyy-MM-dd, or one that does not exist', () => {
    expect(() => leadFilter({ from: '05/11/2026' })).toThrow('from must be a day written yyyy-MM-dd.');
    expect(() => leadFilter({ to: '2026-13-45' })).toThrow('to is not a real day.');
  });

  it('matches the assignee and source exactly, and the city whole in any case', () => {
    const q = leadFilter({ assigned_user_id: 'u1', lead_source: ' Instagram ', city: ' new delhi (ncr) ' });
    expect(q).toMatchObject({ assigned_user_id: 'u1', lead_source: 'Instagram' });
    const city = q.city as RegExp;
    expect(city.test('New Delhi (NCR)')).toBe(true);
    expect(city.test('New Delhi (NCR) East')).toBe(false);
  });

  it('ignores a blank source or city', () => {
    expect(leadFilter({ lead_source: '  ', city: '' })).toEqual({});
  });
});

describe('leadFunnelService.funnel', () => {
  it('reads one type with the same filter, and its leads’ history from its own collection', async () => {
    mockLeads.HOST_LEAD = [
      { _id: 'h1', lead_status: 'Won', created_at: new Date('2026-12-01T10:00:00Z') },
      { _id: 'h2', lead_status: null, created_at: null },
    ];
    mockHistory.mockResolvedValueOnce([{ doc_id: 'h1', old_value: 'New', new_value: 'Won', created_at: new Date('2026-12-03T10:00:00Z') }]);
    const report = await leadFunnelService.funnel({ entity_type: 'HOST_LEAD', city: 'Pune' }, NOW);
    expect(mockFind).toHaveBeenCalledWith('HOST_LEAD', { city: /^Pune$/i });
    expect(mockHistory).toHaveBeenCalledWith({ collection_name: 'host_leads', doc_id: { $in: ['h1', 'h2'] }, field: 'lead_status', action: 'UPDATE' });
    expect(report).toMatchObject({ entity_type: 'HOST_LEAD', truncated: false, generated_at: NOW.toISOString() });
    // h2 has no status: it is no stage, so it is counted, not drawn.
    expect(report.totals).toMatchObject({ leads: 2, won: 1, unstaged: 1, avg_days_to_win: 2 });
    expect(report.by_type).toEqual([{ entity_type: 'HOST_LEAD', leads: 2, open: 0, won: 1, lost: 0, conversion_rate: 1, truncated: false }]);
  });

  it('reads the newest leads up to its cap and says the funnel is partial', async () => {
    mockLeads.VENUE_LEAD = Array.from({ length: MAX_FUNNEL_LEADS + 1 }, (_, i) => ({ _id: `v${i}`, lead_status: 'New', created_at: NOW }));
    const report = await leadFunnelService.funnel({ entity_type: 'VENUE_LEAD' }, NOW);
    expect(report.truncated).toBe(true);
    expect(report.totals.leads).toBe(MAX_FUNNEL_LEADS);
    expect(report.by_type[0].truncated).toBe(true);
    // Read in chunks so no single query carries every id.
    expect(mockHistory).toHaveBeenCalledTimes(Math.ceil(MAX_FUNNEL_LEADS / 5_000));
  });

  it('folds every type together when none is named, each type listed', async () => {
    mockLeads.HOST_LEAD = [{ _id: 'h1', lead_status: 'New', created_at: NOW }];
    mockLeads.CREATOR_LEAD = [{ _id: 'c1', lead_status: 'Won', created_at: NOW }];
    const report = await leadFunnelService.funnel({}, NOW);
    expect(report.entity_type).toBeNull();
    expect(report.by_type.map((t) => [t.entity_type, t.leads])).toEqual([
      ['VENUE_LEAD', 0],
      ['HOST_LEAD', 1],
      ['ECOMM_LEAD', 0],
      ['CREATOR_LEAD', 1],
      ['COMMUNITY_LEAD', 0],
    ]);
    expect(report.stages.map((s) => [s.name, s.reached])).toEqual([
      ['New', 2],
      ['Won', 1],
    ]);
    expect(report.truncated).toBe(false);
  });

  it('reads no history for a type with no leads', async () => {
    await leadFunnelService.funnel({ entity_type: 'ECOMM_LEAD' }, NOW);
    expect(mockHistory).not.toHaveBeenCalled();
  });
});
