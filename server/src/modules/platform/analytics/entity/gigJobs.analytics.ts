import { GIG_EVENT_TYPES, GIG_JOB_STATUSES, GIG_POSTER_ROLES } from '@modules/engagement/gigJob/gigJob.model';
import { consoleLink } from './links';
import type { AnalyticsWindow } from './window';
import { countOf, splitPeriod, sumBy } from './aggregates';
import {
  breakdown,
  countMap,
  fixedSlices,
  kpi,
  linkEverything,
  mean,
  pct,
  topSlices,
  trend,
  type AnalyticsBreakdown,
  type AnalyticsKpi,
  type AnalyticsLeaderboard,
  type AnalyticsTrend,
  type EntityAnalyticsSections,
} from './shapes';
import { loadFreelancers, loadGigCategories, loadGigs, type GigCombo, type GigDay } from './gigJobs.data';

/**
 * Analytics > Gig Jobs: what hosts, venue owners and brand owners post, how
 * much interest their gigs draw, and which freelancers are there to take them.
 */

const HOME = consoleLink('gig-jobs', '/');
const GIGS = consoleLink('gig-jobs', '/gigs');
const INTERESTS = consoleLink('gig-jobs', '/interests');
const FREELANCERS = consoleLink('gig-jobs', '/freelancers');
const CATEGORIES = consoleLink('gig-jobs', '/categories');

/** How many freelancers showed interest in a gig. */
const INTEREST_BANDS = ['NONE_YET', 'ONE_TO_TWO', 'THREE_TO_FIVE', 'SIX_PLUS'] as const;
const CATEGORY_COLUMNS = ['gig_category_posted', 'gig_category_interests', 'gig_category_open', 'gig_category_people'];

type Gigs = Awaited<ReturnType<typeof loadGigs>>;
type Freelancers = Awaited<ReturnType<typeof loadFreelancers>>;

function gigFigures(gigs: Gigs, people: Freelancers, window: AnalyticsWindow) {
  const gig = (valueOf: (row: GigDay) => number) => splitPeriod(gigs.days, window, valueOf);
  return {
    posted: gig((row) => row.posted),
    answered: gig((row) => row.answered),
    interestOnPosted: gig((row) => row.interests),
    openings: gig((row) => row.openings),
    budgeted: gig((row) => row.budgeted),
    budget: gig((row) => row.budget_sum),
    interests: splitPeriod(people.interests, window, countOf),
    joined: splitPeriod(people.joined, window, countOf),
  };
}

type Figures = ReturnType<typeof gigFigures>;

function gigKpis(figures: Figures, gigs: Gigs, people: Freelancers): AnalyticsKpi[] {
  const { posted, answered, interestOnPosted, openings, budgeted, budget, interests, joined } = figures;
  const statuses = countMap(gigs.statuses);
  return [
    kpi('gig_posted', posted.now, posted.before, { link: GIGS }),
    kpi('gig_open', statuses.get('OPEN') ?? 0, null, { link: GIGS }),
    kpi('gig_closed', statuses.get('CLOSED') ?? 0, null, { link: GIGS }),
    kpi('gig_posters', gigs.posters, gigs.postersBefore, { link: GIGS }),
    kpi('gig_openings', openings.now, openings.before, { link: GIGS }),
    kpi('gig_budget', Math.round(mean(budget.now, budgeted.now)), Math.round(mean(budget.before, budgeted.before)), {
      format: 'CURRENCY',
      link: GIGS,
    }),
    kpi('gig_interests', interests.now, interests.before, { link: INTERESTS }),
    kpi(
      'gig_interests_per_gig',
      mean(interestOnPosted.now, posted.now),
      mean(interestOnPosted.before, posted.before),
      { format: 'DECIMAL', link: GIGS }
    ),
    kpi('gig_answered_rate', pct(answered.now, posted.now), pct(answered.before, posted.before), {
      format: 'PERCENT',
      link: GIGS,
    }),
    kpi('gig_freelancers_joined', joined.now, joined.before, { link: FREELANCERS }),
    kpi('gig_freelancers', people.freelancers, null, { link: FREELANCERS }),
    kpi('gig_available', people.available, null, { link: FREELANCERS }),
  ];
}

function gigTrends(figures: Figures, window: AnalyticsWindow): AnalyticsTrend[] {
  return [
    trend(
      'gig_demand',
      window,
      [
        { key: 'gig_posted', values: figures.posted.series },
        { key: 'gig_answered', values: figures.answered.series },
      ],
      'COUNT',
      GIGS
    ),
    trend('gig_supply', window, [
      { key: 'gig_interests', values: figures.interests.series },
      { key: 'gig_freelancers_joined', values: figures.joined.series },
    ]),
  ];
}

/** The band a number of interested freelancers falls in. */
function interestBand(interests: number): (typeof INTEREST_BANDS)[number] {
  if (interests >= 6) return 'SIX_PLUS';
  if (interests >= 3) return 'THREE_TO_FIVE';
  return interests >= 1 ? 'ONE_TO_TWO' : 'NONE_YET';
}

function gigBreakdowns(gigs: Gigs): AnalyticsBreakdown[] {
  const counted = (keyOf: (combo: GigCombo) => string) => sumBy(gigs.combos, keyOf, (combo) => combo.count);
  const cities = counted(({ _id }) => _id.city || 'none');
  const named = [...cities.keys()].filter((city) => city !== 'none');
  const bands = sumBy(
    gigs.interestCounts,
    (row) => interestBand(row._id),
    (row) => row.count
  );
  const inGigs = { link: GIGS };
  return [
    breakdown('gig_by_role', fixedSlices(GIG_POSTER_ROLES, counted(({ _id }) => _id.role)), inGigs),
    breakdown('gig_by_event', fixedSlices(GIG_EVENT_TYPES, counted(({ _id }) => _id.event_type)), inGigs),
    breakdown('gig_by_status', fixedSlices(GIG_JOB_STATUSES, counted(({ _id }) => _id.status)), inGigs),
    breakdown('gig_by_city', topSlices(cities, new Map(named.map((city) => [city, city]))), inGigs),
    breakdown('gig_interest_bands', fixedSlices(INTEREST_BANDS, bands), { ...inGigs, ordered: true }),
  ];
}

type Categories = Awaited<ReturnType<typeof loadGigCategories>>;

/** Categories by gigs posted, then by gigs open, with the interest they drew and the freelancers in them. */
function categoryLeaderboard({ categories, posted, open, freelancers }: Categories): AnalyticsLeaderboard {
  const gigs = new Map(posted.map((row) => [row._id.toHexString(), row]));
  const openGigs = new Map(open.map((row) => [row._id.toHexString(), row.count]));
  const people = new Map(freelancers.map((row) => [row._id.toHexString(), row.count]));
  const rows = categories.map(({ _id, title }) => {
    const id = _id.toHexString();
    const own = gigs.get(id) ?? { posted: 0, interests: 0 };
    return {
      id,
      name: title,
      caption: null,
      values: [own.posted, own.interests, openGigs.get(id) ?? 0, people.get(id) ?? 0],
    };
  });
  return {
    key: 'gig_categories',
    columns: CATEGORY_COLUMNS.map((key) => ({ key, format: 'COUNT' as const })),
    rows: rows
      .filter((row) => row.values.some((value) => value > 0))
      .sort((a, b) => b.values[0] - a.values[0] || b.values[2] - a.values[2] || a.name.localeCompare(b.name))
      .slice(0, 10),
    link: CATEGORIES,
  };
}

export async function gigJobsAnalytics(window: AnalyticsWindow): Promise<EntityAnalyticsSections> {
  const [gigs, people, categories] = await Promise.all([
    loadGigs(window),
    loadFreelancers(window),
    loadGigCategories(window),
  ]);
  const figures = gigFigures(gigs, people, window);
  return linkEverything(
    {
      kpis: gigKpis(figures, gigs, people),
      trends: gigTrends(figures, window),
      breakdowns: gigBreakdowns(gigs),
      leaderboard: categoryLeaderboard(categories),
    },
    HOME
  );
}
