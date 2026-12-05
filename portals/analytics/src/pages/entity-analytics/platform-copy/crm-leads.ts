import type { PageCopy } from './types';

/** CRM Leads. Cities, sources and owners are named by the data; types, stages and bands are named here. */
export const CRM_LEADS_COPY: PageCopy = {
  kpis: {
    lead_total: { title: 'analytics.kpi.leadTotal', hint: 'analytics.kpi.leadTotalHint' },
    lead_new: { title: 'analytics.kpi.leadNew', hint: 'analytics.kpi.leadNewHint' },
    lead_open: { title: 'analytics.kpi.leadOpen', hint: 'analytics.kpi.leadOpenHint' },
    lead_won_rate: { title: 'analytics.kpi.leadWonRate', hint: 'analytics.kpi.leadWonRateHint' },
    lead_quality_score: { title: 'analytics.kpi.leadQualityScore', hint: 'analytics.kpi.leadQualityScoreHint' },
    lead_qualified_rate: { title: 'analytics.kpi.leadQualifiedRate', hint: 'analytics.kpi.leadQualifiedRateHint' },
    lead_unassigned: { title: 'analytics.kpi.leadUnassigned', hint: 'analytics.kpi.leadUnassignedHint' },
    lead_high_priority: { title: 'analytics.kpi.leadHighPriority', hint: 'analytics.kpi.leadHighPriorityHint' },
    lead_late_follow_ups: { title: 'analytics.kpi.leadLateFollowUps', hint: 'analytics.kpi.leadLateFollowUpsHint' },
    lead_on_duncit: { title: 'analytics.kpi.leadOnDuncit', hint: 'analytics.kpi.leadOnDuncitHint' },
    lead_candidates: { title: 'analytics.kpi.leadCandidates', hint: 'analytics.kpi.leadCandidatesHint' },
    lead_candidates_added: {
      title: 'analytics.kpi.leadCandidatesAdded',
      hint: 'analytics.kpi.leadCandidatesAddedHint',
    },
    lead_research_queue: { title: 'analytics.kpi.leadResearchQueue', hint: 'analytics.kpi.leadResearchQueueHint' },
  },
  trends: {
    lead_added: { title: 'analytics.trend.leadAdded', hint: 'analytics.trend.leadAddedHint' },
    lead_by_kind: { title: 'analytics.trend.leadByKind', hint: 'analytics.trend.leadByKindHint' },
    lead_research: { title: 'analytics.trend.leadResearch', hint: 'analytics.trend.leadResearchHint' },
  },
  series: {
    lead_qualified: 'analytics.series.leadQualified',
    lead_won: 'analytics.series.leadWon',
    lead_venue: 'analytics.series.leadVenue',
    lead_host: 'analytics.series.leadHost',
    lead_other: 'analytics.series.leadOther',
    lead_candidates_rejected: 'analytics.series.leadCandidatesRejected',
  },
  breakdowns: {
    lead_by_type: 'analytics.breakdown.leadByType',
    lead_total_by_type: 'analytics.breakdown.leadTotalByType',
    lead_by_status: 'analytics.breakdown.leadByStatus',
    lead_by_source: 'analytics.breakdown.leadBySource',
    lead_by_city: 'analytics.breakdown.leadByCity',
    lead_quality_bands: 'analytics.breakdown.leadQualityBands',
    lead_candidate_status: 'analytics.breakdown.leadCandidateStatus',
  },
  slices: {
    lead_by_type: {
      VENUE_LEAD: 'analytics.slice.leadVenue',
      HOST_LEAD: 'analytics.slice.leadHost',
      ECOMM_LEAD: 'analytics.slice.leadEcomm',
      CREATOR_LEAD: 'analytics.slice.leadCreator',
      COMMUNITY_LEAD: 'analytics.slice.leadCommunity',
    },
    lead_total_by_type: {
      VENUE_LEAD: 'analytics.slice.leadVenue',
      HOST_LEAD: 'analytics.slice.leadHost',
      ECOMM_LEAD: 'analytics.slice.leadEcomm',
      CREATOR_LEAD: 'analytics.slice.leadCreator',
      COMMUNITY_LEAD: 'analytics.slice.leadCommunity',
      WHATSAPP_LEAD: 'analytics.slice.leadWhatsapp',
    },
    lead_by_status: {
      New: 'analytics.slice.leadStageNew',
      Contacted: 'analytics.slice.leadStageContacted',
      Qualified: 'analytics.slice.leadStageQualified',
      'Follow-up': 'analytics.slice.leadStageFollowUp',
      Negotiation: 'analytics.slice.leadStageNegotiation',
      Won: 'analytics.slice.leadStageWon',
      Lost: 'analytics.slice.leadStageLost',
    },
    lead_quality_bands: {
      '0': 'analytics.slice.leadBand0',
      '1': 'analytics.slice.leadBand1',
      '2': 'analytics.slice.leadBand2',
      '3': 'analytics.slice.leadBand3',
      '4': 'analytics.slice.leadBand4',
    },
    lead_candidate_status: {
      NEW: 'analytics.slice.leadCandidateNew',
      ADDED: 'analytics.slice.leadCandidateAdded',
      REJECTED: 'analytics.slice.leadCandidateRejected',
      DUPLICATE: 'analytics.slice.leadCandidateDuplicate',
    },
  },
  leaderboards: {
    lead_owners: {
      title: 'analytics.leaderboard.leadOwners',
      hint: 'analytics.leaderboard.leadOwnersHint',
      name: 'analytics.leaderboard.leadOwner',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    lead_owner_added: 'analytics.leaderboard.leadOwnerAdded',
    lead_owner_open: 'analytics.leaderboard.leadOwnerOpen',
    lead_owner_won: 'analytics.leaderboard.leadOwnerWon',
    lead_owner_late: 'analytics.leaderboard.leadOwnerLate',
  },
};
