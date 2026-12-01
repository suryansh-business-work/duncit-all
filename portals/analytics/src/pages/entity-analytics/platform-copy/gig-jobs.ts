import type { PageCopy } from './types';

/** Gig Jobs: what partners post and who can take it. Cities and categories are named by the data. */
export const GIG_JOBS_COPY: PageCopy = {
  kpis: {
    gig_posted: { title: 'analytics.kpi.gigPosted', hint: 'analytics.kpi.gigPostedHint' },
    gig_open: { title: 'analytics.kpi.gigOpen', hint: 'analytics.kpi.gigOpenHint' },
    gig_closed: { title: 'analytics.kpi.gigClosed', hint: 'analytics.kpi.gigClosedHint' },
    gig_posters: { title: 'analytics.kpi.gigPosters', hint: 'analytics.kpi.gigPostersHint' },
    gig_openings: { title: 'analytics.kpi.gigOpenings', hint: 'analytics.kpi.gigOpeningsHint' },
    gig_budget: { title: 'analytics.kpi.gigBudget', hint: 'analytics.kpi.gigBudgetHint' },
    gig_interests: { title: 'analytics.kpi.gigInterests', hint: 'analytics.kpi.gigInterestsHint' },
    gig_interests_per_gig: {
      title: 'analytics.kpi.gigInterestsPerGig',
      hint: 'analytics.kpi.gigInterestsPerGigHint',
    },
    gig_answered_rate: { title: 'analytics.kpi.gigAnsweredRate', hint: 'analytics.kpi.gigAnsweredRateHint' },
    gig_freelancers_joined: {
      title: 'analytics.kpi.gigFreelancersJoined',
      hint: 'analytics.kpi.gigFreelancersJoinedHint',
    },
    gig_freelancers: { title: 'analytics.kpi.gigFreelancers', hint: 'analytics.kpi.gigFreelancersHint' },
    gig_available: { title: 'analytics.kpi.gigAvailable', hint: 'analytics.kpi.gigAvailableHint' },
  },
  trends: {
    gig_demand: { title: 'analytics.trend.gigDemand', hint: 'analytics.trend.gigDemandHint' },
    gig_supply: { title: 'analytics.trend.gigSupply', hint: 'analytics.trend.gigSupplyHint' },
  },
  series: {
    gig_answered: 'analytics.series.gigAnswered',
  },
  breakdowns: {
    gig_by_role: 'analytics.breakdown.gigByRole',
    gig_by_event: 'analytics.breakdown.gigByEvent',
    gig_by_status: 'analytics.breakdown.gigByStatus',
    gig_by_city: 'analytics.breakdown.gigByCity',
    gig_interest_bands: 'analytics.breakdown.gigInterestBands',
  },
  slices: {
    gig_by_role: {
      HOST: 'analytics.slice.gigHost',
      VENUE_OWNER: 'analytics.slice.gigVenueOwner',
      ECOMM_MANAGER: 'analytics.slice.gigBrandOwner',
    },
    gig_by_event: {
      EVENT: 'analytics.slice.gigEvent',
      WORKSHOP: 'analytics.slice.gigWorkshop',
      OTHER: 'analytics.slice.gigOtherEvent',
    },
    gig_by_status: {
      OPEN: 'analytics.slice.gigOpen',
      CLOSED: 'analytics.slice.gigClosed',
    },
    gig_interest_bands: {
      NONE_YET: 'analytics.slice.gigNoInterest',
      ONE_TO_TWO: 'analytics.slice.gigOneToTwo',
      THREE_TO_FIVE: 'analytics.slice.gigThreeToFive',
      SIX_PLUS: 'analytics.slice.gigSixPlus',
    },
  },
  leaderboards: {
    gig_categories: {
      title: 'analytics.leaderboard.gigCategories',
      hint: 'analytics.leaderboard.gigCategoriesHint',
      name: 'analytics.leaderboard.gigCategory',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    gig_category_posted: 'analytics.leaderboard.gigCategoryPosted',
    gig_category_interests: 'analytics.leaderboard.gigCategoryInterests',
    gig_category_open: 'analytics.leaderboard.gigCategoryOpen',
    gig_category_people: 'analytics.leaderboard.gigCategoryPeople',
  },
};
