/**
 * Analytics > Onboarding against a real database: meeting requests and where
 * they stand, the wait for a meeting, interview decisions, filled surveys,
 * extra-category requests from hosts and the Approvals inbox.
 */
import { Types } from 'mongoose';
import { ApprovalRequestModel } from '@modules/approval/approval.model';
import { HostRequestModel } from '@modules/crm/hostRequest/hostRequest.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { LeadSurveyEntryModel } from '@modules/survey/leadSurveyEntry.model';
import { MeetingModel } from '@modules/survey/meeting.model';
import { onboardingAnalytics } from '../../entity/onboarding.analytics';
import { resolveWindow } from '../../entity/window';
import { total, type EntityAnalyticsSections } from '../../entity/shapes';

const DAY = 86_400_000;
const NOW = new Date();
const ago = (days: number) => new Date(NOW.getTime() - days * DAY - 3_600_000);
const window = resolveWindow(30, NOW);

const MUSIC = new Types.ObjectId();
const SPORT = new Types.ObjectId();
const DANCE = new Types.ObjectId();
const FOOD = new Types.ObjectId();
/** A category that has been deleted since: counted, with no name to show. */
const GONE = new Types.ObjectId();

const kpi = (page: EntityAnalyticsSections, key: string) => page.kpis.find((item) => item.key === key);
const slices = (page: EntityAnalyticsSections, key: string) =>
  Object.fromEntries(
    page.breakdowns.filter((item) => item.key === key).flatMap((item) => item.slices.map((s) => [s.key, s.value]))
  );
const seriesTotal = (page: EntityAnalyticsSections, trendKey: string, seriesKey: string) =>
  total(
    page.trends
      .filter((item) => item.key === trendKey)
      .flatMap((item) => item.series)
      .filter((item) => item.key === seriesKey)
      .flatMap((item) => item.values)
  );

const meeting = (kind: string, status: string, created: number, extra: Record<string, unknown> = {}) => ({
  kind,
  status,
  user_id: new Types.ObjectId(),
  category_id: null,
  requested_at: ago(created),
  scheduled_at: null,
  cancelled_by_staff: false,
  reschedule_count: 0,
  approval_status: 'NONE',
  feedback_sent_at: null,
  created_at: ago(created),
  ...extra,
});

const seedMeetings = () =>
  MeetingModel.collection.insertMany([
    meeting('HOST', 'REQUESTED', 1, { category_id: MUSIC }),
    meeting('HOST', 'SCHEDULED', 2, { category_id: MUSIC, scheduled_at: new Date(NOW.getTime() + 2 * DAY) }),
    // Asked for 10 days ago, held 4 days ago, approved.
    meeting('VENUE', 'DONE', 10, {
      category_id: MUSIC,
      scheduled_at: ago(4),
      approval_status: 'APPROVED',
      feedback_sent_at: ago(3),
    }),
    // Held and not decided; a row from before decisions were kept has no approval status at all.
    meeting('VENUE', 'DONE', 6, { scheduled_at: ago(4), approval_status: undefined }),
    meeting('VENUE', 'DONE', 8, {
      category_id: SPORT,
      scheduled_at: ago(2),
      approval_status: 'DENIED',
      feedback_sent_at: ago(1),
    }),
    meeting('ECOMM', 'CANCELLED', 3, { cancelled_by_staff: true }),
    // Moved to another slot: the old request is cancelled, the new one carries the count.
    meeting('HOST', 'CANCELLED', 5),
    meeting('HOST', 'REQUESTED', 4, { category_id: SPORT, reschedule_count: 1 }),
    meeting('HOST', 'REQUESTED', 1, { category_id: DANCE }),
    // The previous period.
    meeting('CLUB_ADMIN', 'DONE', 50, {
      scheduled_at: ago(45),
      approval_status: 'DENIED',
      feedback_sent_at: ago(44),
    }),
    // Older than both periods: only the queue right now counts them.
    meeting('VENUE', 'DONE', 100, { scheduled_at: ago(95), approval_status: 'PENDING' }),
    meeting('HOST', 'SCHEDULED', 90, { scheduled_at: ago(80) }),
    // Marked done without ever having a slot: no day to count it on.
    meeting('HOST', 'DONE', 90, { approval_status: 'APPROVED', feedback_sent_at: ago(85) }),
  ]);

let requestNo = 0;
const hostRequest = (status: string, created: number, category: Types.ObjectId | null) => {
  requestNo += 1;
  return {
    request_no: `HOSTREQ-${requestNo}`,
    host_user_id: new Types.ObjectId(),
    status,
    category_id: category,
    created_at: ago(created),
  };
};

const seedHostRequests = () =>
  HostRequestModel.collection.insertMany([
    hostRequest('REQUESTED', 1, SPORT),
    hostRequest('ACKNOWLEDGED', 2, FOOD),
    hostRequest('APPROVED', 3, SPORT),
    hostRequest('APPROVED', 5, GONE),
    hostRequest('REQUESTED', 2, null),
    hostRequest('REJECTED', 40, MUSIC),
    hostRequest('REQUESTED', 100, MUSIC),
  ]);

const survey = (source: string, filled: boolean, submitted: number | null) => ({
  entity: 'HOST_LEAD',
  lead_id: new Types.ObjectId(),
  survey_id: new Types.ObjectId(),
  source,
  filled,
  submitted_at: submitted === null ? null : ago(submitted),
  created_at: ago(submitted ?? 1),
});

const seedSurveys = () =>
  LeadSurveyEntryModel.collection.insertMany([
    survey('MANUAL', true, 1),
    survey('LINK', true, 2),
    // A link nobody has answered yet.
    survey('LINK', false, null),
    survey('APP', true, 3),
    survey('APP', true, 40),
    survey('APP', true, 90),
  ]);

const approval = (type: string, status: string, created: number) => ({ type, status, title: 'x', created_at: ago(created) });

const seedApprovals = () =>
  ApprovalRequestModel.collection.insertMany([
    approval('PORTAL_ACCESS', 'PENDING', 1),
    approval('ECOMM_BRAND_CHANGE', 'APPROVED', 2),
    approval('PORTAL_ACCESS', 'PENDING', 4),
    approval('WAREHOUSE_APPROVAL', 'PENDING', 60),
  ]);

describe('onboardingAnalytics', () => {
  describe('with people applying', () => {
    let page: EntityAnalyticsSections;

    beforeEach(async () => {
      await CategoryModel.collection.insertMany(
        [
          { _id: MUSIC, name: 'Music' },
          { _id: SPORT, name: 'Sport' },
          { _id: DANCE, name: 'Dance' },
          { _id: FOOD, name: 'Food' },
        ].map((row) => ({ ...row, slug: row.name.toLowerCase(), level: 'CATEGORY' }))
      );
      await seedMeetings();
      await seedHostRequests();
      await seedSurveys();
      await seedApprovals();
      page = await onboardingAnalytics(window);
    });

    it('counts meeting requests and the meetings held, with the wait between them', () => {
      expect(kpi(page, 'onb_meeting_requests')).toMatchObject({ value: 9, previous: 1 });
      expect(kpi(page, 'onb_meetings_held')).toMatchObject({ value: 3, previous: 1 });
      // Waits of 6, 2 and 6 days against the previous period's 5.
      expect(kpi(page, 'onb_wait_days')).toMatchObject({
        value: 4.7,
        previous: 5,
        format: 'DAYS',
        higher_is_better: false,
      });
    });

    it('counts what waits right now, whenever it was asked for', () => {
      expect(kpi(page, 'onb_waiting')).toMatchObject({ value: 3, previous: null, higher_is_better: false });
      // A slot that has passed is not coming up.
      expect(kpi(page, 'onb_upcoming')).toMatchObject({ value: 1, previous: null });
      expect(kpi(page, 'onb_undecided')).toMatchObject({ value: 2, previous: null, higher_is_better: false });
    });

    it('counts interview decisions by when they were made', () => {
      expect(kpi(page, 'onb_approved')).toMatchObject({ value: 1, previous: 0 });
      expect(kpi(page, 'onb_approval_rate')).toMatchObject({ value: 50, previous: 0, format: 'PERCENT' });
    });

    it('counts filled surveys, extra-category requests and the Approvals inbox', () => {
      expect(kpi(page, 'onb_surveys_filled')).toMatchObject({ value: 3, previous: 1 });
      expect(kpi(page, 'onb_host_requests')).toMatchObject({ value: 5, previous: 1 });
      expect(kpi(page, 'onb_host_requests_open')).toMatchObject({ value: 4, previous: null, higher_is_better: false });
      expect(kpi(page, 'onb_approvals_pending')).toMatchObject({ value: 3, previous: null, higher_is_better: false });
    });

    it('tells a rejection by staff from a cancellation, as the Onboarding tables do', () => {
      expect(slices(page, 'onb_meeting_status')).toEqual({
        REQUESTED: 3,
        SCHEDULED: 1,
        DONE: 3,
        REJECTED: 1,
        CANCELLED: 1,
      });
      expect(slices(page, 'onb_meeting_kind')).toEqual({ VENUE: 3, HOST: 5, ECOMM: 1, CLUB_ADMIN: 0, FREELANCER: 0 });
      expect(slices(page, 'onb_approval_status')).toEqual({ NONE: 1, PENDING: 0, APPROVED: 1, DENIED: 1 });
    });

    it('splits surveys, host requests and the inbox', () => {
      expect(slices(page, 'onb_survey_source')).toEqual({ MANUAL: 1, LINK: 1, APP: 1 });
      expect(slices(page, 'onb_host_request_status')).toEqual({
        REQUESTED: 2,
        ACKNOWLEDGED: 1,
        APPROVED: 2,
        REJECTED: 0,
      });
      expect(slices(page, 'onb_approvals_by_type')).toEqual({
        ECOMM_BRAND_CHANGE: 0,
        ECOMM_PRODUCT_CHANGE: 0,
        WAREHOUSE_APPROVAL: 1,
        PORTAL_ACCESS: 2,
      });
    });

    it('draws the same totals over time', () => {
      expect(seriesTotal(page, 'onb_meetings', 'onb_meeting_requests')).toBe(9);
      expect(seriesTotal(page, 'onb_meetings', 'onb_meetings_held')).toBe(3);
      expect(seriesTotal(page, 'onb_meetings', 'onb_moved')).toBe(1);
      expect(seriesTotal(page, 'onb_decisions', 'onb_approved')).toBe(1);
      expect(seriesTotal(page, 'onb_decisions', 'onb_denied')).toBe(1);
      expect(seriesTotal(page, 'onb_inflow', 'onb_surveys_filled')).toBe(3);
      expect(seriesTotal(page, 'onb_inflow', 'onb_host_requests')).toBe(5);
      expect(seriesTotal(page, 'onb_inflow', 'onb_approvals_raised')).toBe(3);
    });

    it('ranks categories by everything asked for in them, meetings breaking ties', () => {
      expect(page.leaderboard?.columns.map((column) => column.key)).toEqual([
        'onb_category_meetings',
        'onb_category_held',
        'onb_category_approved',
        'onb_category_host_requests',
      ]);
      expect(page.leaderboard?.rows).toEqual([
        { id: SPORT.toHexString(), name: 'Sport', caption: null, values: [2, 1, 0, 2] },
        { id: MUSIC.toHexString(), name: 'Music', caption: null, values: [3, 1, 1, 0] },
        { id: DANCE.toHexString(), name: 'Dance', caption: null, values: [1, 0, 0, 0] },
        { id: FOOD.toHexString(), name: 'Food', caption: null, values: [0, 0, 0, 1] },
        { id: GONE.toHexString(), name: '', caption: null, values: [0, 0, 0, 1] },
      ]);
    });

    it('links every widget to the console it is worked on', () => {
      expect(page.link).toEqual({ surface: 'onboarding', path: '/' });
      expect(kpi(page, 'onb_waiting')?.link).toEqual({ surface: 'onboarding', path: '/meetings/calendar' });
      expect(kpi(page, 'onb_surveys_filled')?.link).toEqual({ surface: 'onboarding', path: '/surveys' });
      expect(kpi(page, 'onb_host_requests')?.link).toEqual({ surface: 'onboarding', path: '/host-requests' });
      expect(kpi(page, 'onb_approvals_pending')?.link).toEqual({ surface: 'admin', path: '/approvals' });
      expect(page.kpis.every((item) => item.link)).toBe(true);
      expect(page.trends.every((item) => item.link)).toBe(true);
      expect(page.breakdowns.every((item) => item.link)).toBe(true);
    });
  });

  it('is all zeroes when nobody has applied', async () => {
    const page = await onboardingAnalytics(window);

    expect(page.kpis.map((item) => item.value)).toEqual(page.kpis.map(() => 0));
    expect(page.trends.flatMap((item) => item.series).every((item) => total(item.values) === 0)).toBe(true);
    expect(slices(page, 'onb_meeting_status')).toEqual({
      REQUESTED: 0,
      SCHEDULED: 0,
      DONE: 0,
      REJECTED: 0,
      CANCELLED: 0,
    });
    expect(page.leaderboard?.rows).toEqual([]);
  });
});
