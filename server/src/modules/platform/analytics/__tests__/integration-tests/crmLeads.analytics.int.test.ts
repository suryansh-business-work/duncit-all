/**
 * Analytics > CRM Leads against a real database: the five lead collections
 * added up, the leads added in each period, what stands open right now, the
 * quality bands, the owners and the Lead Research queue.
 */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { CommunityLeadModel, CreatorLeadModel } from '@modules/crm/prospectLead/prospectLead.model';
import { EcommLeadModel, HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { LeadCandidateModel } from '@modules/crm/leadResearch/leadResearch.model';
import { LeadStageModel } from '@modules/crm/leadStage/leadStage.model';
import { leadStageService } from '@modules/crm/leadStage/leadStage.service';
import { WaUserLeadModel } from '@modules/crm/whatsapp/whatsapp.model';
import { crmLeadsAnalytics } from '../../entity/crmLeads.analytics';
import { resolveWindow } from '../../entity/window';
import { total, type EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const ASHA = new Types.ObjectId();
const BELA = new Types.ObjectId();

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(
    page.breakdowns.filter((item) => item.key === key).flatMap((item) => item.slices.map((s) => [s.key, s.value]))
  );
const labels = (page: EntityAnalyticsSections, key: string) =>
  page.breakdowns.filter((item) => item.key === key).flatMap((item) => item.slices.map((s) => s.label));
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, seriesKey: string) =>
  total(
    page.trends
      .filter((item) => item.key === trendKey)
      .flatMap((item) => item.series)
      .filter((item) => item.key === seriesKey)
      .flatMap((item) => item.values)
  );

const owned = (id: Types.ObjectId, name: string) => ({ assigned_user_id: id.toHexString(), assigned_to: name });
const quality = (score: number, qualification: string) => ({ quality: { score, qualification } });

async function seedLeads() {
  await UserModel.collection.insertMany([
    {
      _id: ASHA,
      profile: { first_name: 'Asha', last_name: 'Rao' },
      auth: { email: 'asha@duncit.com', phone: { number: '9000000001' } },
      metadata: { deleted_at: null },
    },
    // A team member whose account carries no name: the name copied onto the lead is used.
    {
      _id: BELA,
      profile: { first_name: '', last_name: '' },
      auth: { email: 'bela@duncit.com', phone: { number: '9000000002' } },
      metadata: { deleted_at: null },
    },
    {
      _id: new Types.ObjectId(),
      profile: { first_name: 'Mem', last_name: 'Ber' },
      auth: { email: 'member@x.com', phone: { number: '9000000003' } },
      metadata: { deleted_at: null },
    },
    // A deleted account is nobody's match.
    {
      _id: new Types.ObjectId(),
      profile: { first_name: 'Gone', last_name: 'User' },
      auth: { email: 'gone@x.com', phone: { number: '9000000004' } },
      metadata: { deleted_at: ago(1) },
    },
  ]);
  await VenueLeadModel.collection.insertMany([
    {
      venue_name: 'The Barn',
      created_at: ago(1),
      lead_status: 'New',
      priority: 'High',
      lead_source: 'Instagram',
      city: 'Delhi',
      next_follow_up_date: ago(1),
      contacts: [{ email: 'member@x.com', mobile_number: '', whatsapp_number: '' }],
      ...owned(ASHA, 'Asha'),
      ...quality(85, 'QUALIFIED'),
    },
    // Won: its past follow-up date is no longer late, and it is not open.
    {
      venue_name: 'The Loft',
      created_at: ago(2),
      lead_status: 'Won',
      priority: 'Low',
      lead_source: '',
      city: 'Delhi',
      next_follow_up_date: ago(3),
      ...owned(ASHA, 'Asha'),
      ...quality(100, 'QUALIFIED'),
    },
    // The previous period.
    {
      venue_name: 'Old Hall',
      created_at: ago(40),
      lead_status: 'Lost',
      priority: 'High',
      lead_source: 'Referral',
      city: 'Pune',
      next_follow_up_date: ago(20),
      contacts: [{ email: 'gone@x.com', mobile_number: '9000000004', whatsapp_number: '' }],
      ...quality(55, 'NOT_QUALIFIED'),
    },
    // Older than both periods: only what stands open right now counts it.
    { venue_name: 'Ancient', created_at: ago(90), lead_status: 'New', priority: 'High', city: 'Agra', next_follow_up_date: null },
  ]);
  await HostLeadModel.collection.insertMany([
    {
      host_name: 'Hari',
      created_at: ago(3),
      lead_status: 'Qualified',
      priority: 'Medium',
      lead_source: 'Instagram',
      city: 'Mumbai',
      next_follow_up_date: new Date(NOW.getTime() + 5 * DAY),
      contacts: [{ email: '', mobile_number: '9000000003', whatsapp_number: '' }],
      assigned_user_id: null,
      assigned_to: 'Legacy Person',
      ...quality(15, 'PENDING_VERIFICATION'),
    },
    { host_name: 'Hema', created_at: ago(45), lead_status: 'Won', priority: 'Low', city: '', ...owned(ASHA, 'Asha') },
  ]);
  await EcommLeadModel.collection.insertOne({
    seller_name: 'Soap Co',
    created_at: ago(4),
    lead_status: 'Contacted',
    priority: 'High',
    lead_source: 'Website',
    city: '',
    assigned_user_id: null,
    assigned_to: '',
  });
  await CreatorLeadModel.collection.insertOne({
    creator_name: 'Cia',
    created_at: ago(5),
    lead_status: 'New',
    priority: 'Medium',
    ...owned(BELA, 'Bela'),
  });
  await CommunityLeadModel.collection.insertOne({
    community_name: 'Runners',
    created_at: ago(35),
    lead_status: 'New',
    priority: 'Medium',
    city: 'Delhi',
  });
}

const candidate = (status: string, created: number, decided: number | null) => ({
  lead_type: 'VENUE_LEAD',
  origin: 'DISCOVERY',
  name: `Candidate ${status} ${created}`,
  status,
  created_at: ago(created),
  decided_at: decided === null ? null : ago(decided),
});

const seedResearch = () =>
  LeadCandidateModel.collection.insertMany([
    candidate('NEW', 1, null),
    candidate('ADDED', 2, 1),
    candidate('REJECTED', 3, 2),
    candidate('DUPLICATE', 4, null),
    // Found and added in the previous period.
    candidate('ADDED', 50, 40),
    // Older than both periods, still waiting for review.
    candidate('NEW', 100, null),
  ]);

describe('crmLeadsAnalytics', () => {
  describe('with leads of every type', () => {
    let page: EntityAnalyticsSections;

    beforeEach(async () => {
      await seedLeads();
      await seedResearch();
      // WhatsApp leads of the CRM's own account count into the total; another account's do not.
      await WaUserLeadModel.collection.insertMany([
        { connection_key: 'default', phone: '1', created_at: ago(400) },
        { connection_key: 'default', phone: '2', created_at: ago(1) },
        { connection_key: 'other', phone: '3', created_at: ago(1) },
      ]);
      page = await crmLeadsAnalytics(window);
    });

    it('counts the leads added in the period with the previous period beside them', () => {
      expect(kpi(page, 'lead_new')).toMatchObject({ value: 5, previous: 3, format: 'COUNT' });
      expect(kpi(page, 'lead_won_rate')).toMatchObject({ value: 20, previous: 33.3, format: 'PERCENT' });
      // 85, 100 and 15 against the previous period's single 55; unscored leads are left out.
      expect(kpi(page, 'lead_quality_score')).toMatchObject({ value: 66.7, previous: 55, format: 'DECIMAL' });
      expect(kpi(page, 'lead_qualified_rate')).toMatchObject({ value: 66.7, previous: 0 });
    });

    it('adds every lead the CRM holds, whenever it was added, into one total', () => {
      expect(page.kpis[0]).toMatchObject({ key: 'lead_total', value: 11, previous: null, format: 'COUNT' });
      expect(page.kpis[0].link).toEqual({ surface: 'crm', path: '/leads-dashboard' });
      expect(slices(page, 'lead_total_by_type')).toEqual({
        VENUE_LEAD: 4,
        HOST_LEAD: 2,
        ECOMM_LEAD: 1,
        CREATOR_LEAD: 1,
        COMMUNITY_LEAD: 1,
        WHATSAPP_LEAD: 2,
      });
      expect(page.breakdowns.find((item) => item.key === 'lead_total_by_type')).toMatchObject({ scope: 'ALL_TIME' });
    });

    it('counts what stands open right now, whenever it was added', () => {
      expect(kpi(page, 'lead_open')).toMatchObject({ value: 6, previous: null });
      expect(kpi(page, 'lead_unassigned')).toMatchObject({ value: 3, previous: null, higher_is_better: false });
      // The lost high-priority lead is not open any more.
      expect(kpi(page, 'lead_high_priority')?.value).toBe(3);
      // Won and lost leads, a date still to come and a lead with no date are not late.
      expect(kpi(page, 'lead_late_follow_ups')).toMatchObject({ value: 1, higher_is_better: false });
    });

    it('counts leads whose contact is a Duncit account, never a deleted one', () => {
      expect(kpi(page, 'lead_on_duncit')).toMatchObject({ value: 2, previous: null });
    });

    it('counts research candidates by when they were found and by when they were decided', () => {
      expect(kpi(page, 'lead_candidates')).toMatchObject({ value: 4, previous: 1 });
      expect(kpi(page, 'lead_candidates_added')).toMatchObject({ value: 1, previous: 1 });
      expect(kpi(page, 'lead_research_queue')).toMatchObject({ value: 2, previous: null, higher_is_better: false });
      expect(slices(page, 'lead_candidate_status')).toEqual({ NEW: 1, ADDED: 1, REJECTED: 1, DUPLICATE: 1 });
    });

    it('splits leads by type, stage, source, city and score band', () => {
      expect(slices(page, 'lead_by_type')).toEqual({
        VENUE_LEAD: 2,
        HOST_LEAD: 1,
        ECOMM_LEAD: 1,
        CREATOR_LEAD: 1,
        COMMUNITY_LEAD: 0,
      });
      expect(slices(page, 'lead_by_status')).toEqual({
        New: 4,
        Contacted: 1,
        Qualified: 1,
        'Follow-up': 0,
        Negotiation: 0,
        Won: 2,
        Lost: 1,
      });
      expect(slices(page, 'lead_by_source')).toEqual({ Instagram: 2, none: 2, Website: 1 });
      expect(slices(page, 'lead_by_city')).toEqual({ Delhi: 2, none: 2, Mumbai: 1 });
      // Named by the data, except the blank one, which the console words.
      expect(labels(page, 'lead_by_city')).toEqual(['Delhi', null, 'Mumbai']);
      expect(slices(page, 'lead_quality_bands')).toEqual({ '0': 1, '1': 0, '2': 1, '3': 0, '4': 2 });
    });

    it('draws the same totals over time', () => {
      expect(seriesTotal(page, 'lead_added', 'lead_new')).toBe(5);
      expect(seriesTotal(page, 'lead_added', 'lead_qualified')).toBe(2);
      expect(seriesTotal(page, 'lead_added', 'lead_won')).toBe(1);
      expect(seriesTotal(page, 'lead_by_kind', 'lead_venue')).toBe(2);
      expect(seriesTotal(page, 'lead_by_kind', 'lead_host')).toBe(1);
      expect(seriesTotal(page, 'lead_by_kind', 'lead_other')).toBe(2);
      expect(seriesTotal(page, 'lead_research', 'lead_candidates')).toBe(4);
      expect(seriesTotal(page, 'lead_research', 'lead_candidates_added')).toBe(1);
      expect(seriesTotal(page, 'lead_research', 'lead_candidates_rejected')).toBe(1);
    });

    it('ranks owners by the leads added to them, across lead types', () => {
      expect(page.leaderboard?.columns.map((column) => column.key)).toEqual([
        'lead_owner_added',
        'lead_owner_open',
        'lead_owner_won',
        'lead_owner_late',
      ]);
      expect(page.leaderboard?.rows).toEqual([
        { id: ASHA.toHexString(), name: 'Asha Rao', caption: null, values: [2, 1, 2, 1] },
        { id: BELA.toHexString(), name: 'Bela', caption: null, values: [1, 1, 0, 0] },
        // An older portal only typed a name.
        { id: 'Legacy Person', name: 'Legacy Person', caption: null, values: [1, 1, 0, 0] },
      ]);
    });

    it('links every widget to the CRM', () => {
      expect(page.link).toEqual({ surface: 'crm', path: '/' });
      expect(kpi(page, 'lead_quality_score')?.link).toEqual({ surface: 'crm', path: '/lead-quality/analytics' });
      expect(kpi(page, 'lead_late_follow_ups')?.link).toEqual({ surface: 'crm', path: '/reminders' });
      expect(kpi(page, 'lead_candidates')?.link).toEqual({ surface: 'crm', path: '/lead-research' });
      expect(page.kpis.every((item) => item.link)).toBe(true);
      expect(page.trends.every((item) => item.link)).toBe(true);
      expect(page.breakdowns.every((item) => item.link)).toBe(true);
    });
  });

  it('is all zeroes for a CRM with no leads', async () => {
    const page = await crmLeadsAnalytics(window);

    expect(page.kpis.map((item) => item.value)).toEqual(page.kpis.map(() => 0));
    expect(page.trends.flatMap((item) => item.series).every((item) => total(item.values) === 0)).toBe(true);
    expect(slices(page, 'lead_by_status').Won).toBe(0);
    expect(slices(page, 'lead_by_city')).toEqual({});
    expect(page.leaderboard?.rows).toEqual([]);
  });

  it('counts a lead as won on its type’s Won stage, whatever it is called now', async () => {
    await LeadStageModel.create([
      { entity_type: 'CREATOR_LEAD', name: 'Pitched', name_key: 'pitched', tone: 'INFO', phase: 'SALES', outcome: 'OPEN', sort_order: 0 },
      { entity_type: 'CREATOR_LEAD', name: 'Signed', name_key: 'signed', tone: 'SUCCESS', phase: 'SALES', outcome: 'WON', sort_order: 1 },
      { entity_type: 'CREATOR_LEAD', name: 'Passed', name_key: 'passed', tone: 'ERROR', phase: 'SALES', outcome: 'LOST', sort_order: 2 },
    ]);
    leadStageService.forget('CREATOR_LEAD');
    await CreatorLeadModel.create([
      { creator_name: 'Kabir', lead_status: 'Signed', created_at: ago(2) },
      { creator_name: 'Meera', lead_status: 'Passed', created_at: ago(2) },
      // An old status that is no longer a stage still counts as open.
      { creator_name: 'Old', lead_status: 'Won', created_at: ago(2) },
    ]);

    const page = await crmLeadsAnalytics(window);

    expect(kpi(page, 'lead_won_rate')?.value).toBe(33.3);
    expect(kpi(page, 'lead_open')?.value).toBe(1);
    // A stage added in Settings gets a slice named by itself; built-in ones keep their translated label.
    expect(slices(page, 'lead_by_status')).toMatchObject({ Signed: 1, Passed: 1, Pitched: 0, Won: 1 });
    expect(labels(page, 'lead_by_status')).toEqual(expect.arrayContaining(['Signed', 'Passed', 'Pitched']));
    expect(labels(page, 'lead_by_status').filter((label) => label === null)).toHaveLength(7);
    leadStageService.forget('CREATOR_LEAD');
  });
});
