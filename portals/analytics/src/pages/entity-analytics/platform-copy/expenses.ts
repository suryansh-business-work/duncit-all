import type { PageCopy } from './types';

/**
 * Money > Expenses. The company ledger's categories, uses and payment methods are
 * named by Finance's own options, and cities by the data; the rest is named here.
 */
export const EXPENSES_COPY: PageCopy = {
  kpis: {
    exp_company: { title: 'analytics.kpi.expCompany', hint: 'analytics.kpi.expCompanyHint' },
    exp_refunds: { title: 'analytics.kpi.expRefunds', hint: 'analytics.kpi.expRefundsHint' },
    exp_compensated: { title: 'analytics.kpi.expCompensated', hint: 'analytics.kpi.expCompensatedHint' },
    exp_owed: { title: 'analytics.kpi.expOwed', hint: 'analytics.kpi.expOwedHint' },
    exp_pods: { title: 'analytics.kpi.expPods', hint: 'analytics.kpi.expPodsHint' },
    exp_pod_average: { title: 'analytics.kpi.expPodAverage', hint: 'analytics.kpi.expPodAverageHint' },
    exp_missing_bills: { title: 'analytics.kpi.expMissingBills', hint: 'analytics.kpi.expMissingBillsHint' },
    exp_claims: { title: 'analytics.kpi.expClaims', hint: 'analytics.kpi.expClaimsHint' },
    exp_claim_amount: { title: 'analytics.kpi.expClaimAmount', hint: 'analytics.kpi.expClaimAmountHint' },
    exp_claim_approved: { title: 'analytics.kpi.expClaimApproved', hint: 'analytics.kpi.expClaimApprovedHint' },
    exp_claims_waiting: { title: 'analytics.kpi.expClaimsWaiting', hint: 'analytics.kpi.expClaimsWaitingHint' },
    exp_claim_days: { title: 'analytics.kpi.expClaimDays', hint: 'analytics.kpi.expClaimDaysHint' },
  },
  trends: {
    exp_spend: { title: 'analytics.trend.expSpend', hint: 'analytics.trend.expSpendHint' },
    exp_claim_money: { title: 'analytics.trend.expClaimMoney', hint: 'analytics.trend.expClaimMoneyHint' },
    exp_claim_flow: { title: 'analytics.trend.expClaimFlow', hint: 'analytics.trend.expClaimFlowHint' },
  },
  series: {
    exp_claims_approved: 'analytics.series.expClaimsApproved',
    exp_claims_rejected: 'analytics.series.expClaimsRejected',
  },
  breakdowns: {
    exp_by_relation: 'analytics.breakdown.expByRelation',
    exp_by_method: 'analytics.breakdown.expByMethod',
    exp_compensation: 'analytics.breakdown.expCompensation',
    exp_pod_categories: 'analytics.breakdown.expPodCategories',
    exp_pod_cities: 'analytics.breakdown.expPodCities',
    exp_claim_categories: 'analytics.breakdown.expClaimCategories',
  },
  slices: {
    exp_compensation: {
      PENDING: 'analytics.slice.expCompensationPending',
      PARTIAL: 'analytics.slice.expCompensationPartial',
      FULL: 'analytics.slice.expCompensationFull',
      REJECTED: 'analytics.slice.expCompensationRejected',
    },
    exp_pod_categories: {
      VENUE_RENT: 'analytics.slice.expPodVenueRent',
      EQUIPMENT: 'analytics.slice.expPodEquipment',
      REFRESHMENTS: 'analytics.slice.expPodRefreshments',
      TRANSPORT: 'analytics.slice.expPodTransport',
      STAFF: 'analytics.slice.expPodStaff',
      PHOTOGRAPHY: 'analytics.slice.expPodPhotography',
      MARKETING: 'analytics.slice.expPodMarketing',
      PRIZES: 'analytics.slice.expPodPrizes',
      MATERIALS: 'analytics.slice.expPodMaterials',
      PERMITS: 'analytics.slice.expPodPermits',
      OTHER: 'analytics.slice.expPodOther',
    },
    exp_claim_categories: {
      TRAVEL: 'analytics.slice.expClaimTravel',
      FUEL: 'analytics.slice.expClaimFuel',
      MEALS: 'analytics.slice.expClaimMeals',
      ACCOMMODATION: 'analytics.slice.expClaimAccommodation',
      OFFICE_SUPPLIES: 'analytics.slice.expClaimOfficeSupplies',
      SOFTWARE: 'analytics.slice.expClaimSoftware',
      INTERNET: 'analytics.slice.expClaimInternet',
      PHONE: 'analytics.slice.expClaimPhone',
      TRAINING: 'analytics.slice.expClaimTraining',
      CLIENT_ENTERTAINMENT: 'analytics.slice.expClaimClientEntertainment',
      MEDICAL: 'analytics.slice.expClaimMedical',
      OTHER: 'analytics.slice.expClaimOther',
    },
  },
  leaderboards: {
    exp_top_categories: {
      title: 'analytics.leaderboard.expTopCategories',
      hint: 'analytics.leaderboard.expTopCategoriesHint',
      name: 'analytics.leaderboard.expCategory',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    exp_col_amount: 'analytics.leaderboard.expColAmount',
    exp_col_share: 'analytics.leaderboard.expColShare',
    exp_col_count: 'analytics.leaderboard.expColCount',
    exp_col_average: 'analytics.leaderboard.expColAverage',
    exp_col_refunds: 'analytics.leaderboard.expColRefunds',
  },
};
