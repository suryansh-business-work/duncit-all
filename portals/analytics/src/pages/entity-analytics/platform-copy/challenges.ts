import type { PageCopy } from './types';

/**
 * Business > Challenges: pod challenges and the leaderboards' points. Tools and
 * templates are named by the data; statuses, modes and boards are named here.
 */
export const CHALLENGES_COPY: PageCopy = {
  kpis: {
    chl_created: { title: 'analytics.kpi.chlCreated', hint: 'analytics.kpi.chlCreatedHint' },
    chl_started: { title: 'analytics.kpi.chlStarted', hint: 'analytics.kpi.chlStartedHint' },
    chl_completed: { title: 'analytics.kpi.chlCompleted', hint: 'analytics.kpi.chlCompletedHint' },
    chl_completion_rate: { title: 'analytics.kpi.chlCompletionRate', hint: 'analytics.kpi.chlCompletionRateHint' },
    chl_participants: { title: 'analytics.kpi.chlParticipants', hint: 'analytics.kpi.chlParticipantsHint' },
    chl_avg_participants: { title: 'analytics.kpi.chlAvgParticipants', hint: 'analytics.kpi.chlAvgParticipantsHint' },
    chl_play_time: { title: 'analytics.kpi.chlPlayTime', hint: 'analytics.kpi.chlPlayTimeHint' },
    chl_live: { title: 'analytics.kpi.chlLive', hint: 'analytics.kpi.chlLiveHint' },
    chl_templates: { title: 'analytics.kpi.chlTemplates', hint: 'analytics.kpi.chlTemplatesHint' },
    chl_results: { title: 'analytics.kpi.chlResults', hint: 'analytics.kpi.chlResultsHint' },
    chl_points: { title: 'analytics.kpi.chlPoints', hint: 'analytics.kpi.chlPointsHint' },
    chl_earners: { title: 'analytics.kpi.chlEarners', hint: 'analytics.kpi.chlEarnersHint' },
  },
  trends: {
    chl_activity: { title: 'analytics.trend.chlActivity', hint: 'analytics.trend.chlActivityHint' },
    chl_taking_part: { title: 'analytics.trend.chlTakingPart', hint: 'analytics.trend.chlTakingPartHint' },
    chl_ledger: { title: 'analytics.trend.chlLedger', hint: 'analytics.trend.chlLedgerHint' },
  },
  series: {},
  breakdowns: {
    chl_by_status: 'analytics.breakdown.chlByStatus',
    chl_by_tool: 'analytics.breakdown.chlByTool',
    chl_by_mode: 'analytics.breakdown.chlByMode',
    chl_points_by_board: 'analytics.breakdown.chlPointsByBoard',
    chl_earners_by_board: 'analytics.breakdown.chlEarnersByBoard',
  },
  slices: {
    chl_by_status: {
      DRAFT: 'analytics.slice.chlDraft',
      SCHEDULED: 'analytics.slice.chlScheduled',
      LIVE: 'analytics.slice.chlLive',
      PAUSED: 'analytics.slice.chlPaused',
      COMPLETED: 'analytics.slice.chlCompleted',
      CANCELLED: 'analytics.slice.chlCancelled',
      ARCHIVED: 'analytics.slice.chlArchived',
    },
    chl_by_mode: {
      INDIVIDUAL: 'analytics.slice.chlIndividual',
      TEAM: 'analytics.slice.chlTeam',
    },
    chl_points_by_board: {
      USER: 'analytics.slice.chlPointsUser',
      HOST: 'analytics.slice.chlPointsHost',
      CLUB_ADMIN: 'analytics.slice.chlPointsClubAdmin',
      VENUE: 'analytics.slice.chlPointsVenue',
      BRAND: 'analytics.slice.chlPointsBrand',
    },
    chl_earners_by_board: {
      USER: 'analytics.slice.chlEarnersUser',
      HOST: 'analytics.slice.chlEarnersHost',
      CLUB_ADMIN: 'analytics.slice.chlEarnersClubAdmin',
      VENUE: 'analytics.slice.chlEarnersVenue',
      BRAND: 'analytics.slice.chlEarnersBrand',
    },
  },
  leaderboards: {
    chl_top_templates: {
      title: 'analytics.leaderboard.chlTopTemplates',
      hint: 'analytics.leaderboard.chlTopTemplatesHint',
      name: 'analytics.leaderboard.chlTemplate',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    chl_started: 'analytics.leaderboard.chlStarted',
    chl_completed: 'analytics.leaderboard.chlCompleted',
    chl_completion_rate: 'analytics.leaderboard.chlCompletionRate',
    chl_participants: 'analytics.leaderboard.chlParticipants',
    chl_avg_participants: 'analytics.leaderboard.chlAvgParticipants',
  },
};
