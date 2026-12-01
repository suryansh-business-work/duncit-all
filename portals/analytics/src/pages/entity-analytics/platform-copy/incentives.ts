import type { PageCopy } from './types';

/** Money > Incentives. Commission offers are named by the data; charges, states and modes are named here. */
export const INCENTIVES_COPY: PageCopy = {
  kpis: {
    inc_offer_pods: { title: 'analytics.kpi.incOfferPods', hint: 'analytics.kpi.incOfferPodsHint' },
    inc_members_added: { title: 'analytics.kpi.incMembersAdded', hint: 'analytics.kpi.incMembersAddedHint' },
    inc_waived: { title: 'analytics.kpi.incWaived', hint: 'analytics.kpi.incWaivedHint' },
    inc_offers_running: { title: 'analytics.kpi.incOffersRunning', hint: 'analytics.kpi.incOffersRunningHint' },
    inc_smart_shown: { title: 'analytics.kpi.incSmartShown', hint: 'analytics.kpi.incSmartShownHint' },
    inc_smart_conversion: { title: 'analytics.kpi.incSmartConversion', hint: 'analytics.kpi.incSmartConversionHint' },
    inc_smart_discount: { title: 'analytics.kpi.incSmartDiscount', hint: 'analytics.kpi.incSmartDiscountHint' },
    inc_printed_coins: { title: 'analytics.kpi.incPrintedCoins', hint: 'analytics.kpi.incPrintedCoinsHint' },
    inc_printed_redeemed: { title: 'analytics.kpi.incPrintedRedeemed', hint: 'analytics.kpi.incPrintedRedeemedHint' },
    inc_printed_outstanding: {
      title: 'analytics.kpi.incPrintedOutstanding',
      hint: 'analytics.kpi.incPrintedOutstandingHint',
    },
    inc_card_orders: { title: 'analytics.kpi.incCardOrders', hint: 'analytics.kpi.incCardOrdersHint' },
    inc_news_subscribers: { title: 'analytics.kpi.incNewsSubscribers', hint: 'analytics.kpi.incNewsSubscribersHint' },
  },
  trends: {
    inc_offers: { title: 'analytics.trend.incOffers', hint: 'analytics.trend.incOffersHint' },
    inc_cost: { title: 'analytics.trend.incCost', hint: 'analytics.trend.incCostHint' },
    inc_smart: { title: 'analytics.trend.incSmart', hint: 'analytics.trend.incSmartHint' },
  },
  series: {
    inc_offers_settled: 'analytics.series.incOffersSettled',
    inc_offers_released: 'analytics.series.incOffersReleased',
    inc_smart_bookings: 'analytics.series.incSmartBookings',
  },
  breakdowns: {
    inc_waived_lines: 'analytics.breakdown.incWaivedLines',
    inc_use_status: 'analytics.breakdown.incUseStatus',
    inc_members_by_kind: 'analytics.breakdown.incMembersByKind',
    inc_printed_state: 'analytics.breakdown.incPrintedState',
    inc_printed_for: 'analytics.breakdown.incPrintedFor',
    inc_orders_by_mode: 'analytics.breakdown.incOrdersByMode',
  },
  slices: {
    inc_waived_lines: {
      PLATFORM_FEE: 'analytics.slice.incLinePlatformFee',
      HOST_COMMISSION: 'analytics.slice.incLineHostCommission',
      VENUE_COMMISSION: 'analytics.slice.incLineVenueCommission',
      CLUB_ADMIN: 'analytics.slice.incLineClubAdmin',
    },
    inc_use_status: {
      RESERVED: 'analytics.slice.incUseReserved',
      REDEEMED: 'analytics.slice.incUseRedeemed',
      RELEASED: 'analytics.slice.incUseReleased',
    },
    inc_members_by_kind: {
      HOST: 'analytics.slice.incKindHost',
      VENUE: 'analytics.slice.incKindVenue',
    },
    inc_printed_state: {
      ACTIVE: 'analytics.slice.incCardActive',
      REDEEMED: 'analytics.slice.incCardRedeemed',
      EXPIRED: 'analytics.slice.incCardExpired',
      VOID: 'analytics.slice.incCardVoid',
    },
    inc_printed_for: {
      ORDER: 'analytics.slice.incForOrder',
      MEMBERS: 'analytics.slice.incForMembers',
      HANDED_OUT: 'analytics.slice.incForHandedOut',
    },
    inc_orders_by_mode: {
      DIGITAL: 'analytics.slice.incModeDigital',
      PHYSICAL: 'analytics.slice.incModePhysical',
    },
  },
  leaderboards: {
    inc_top_offers: {
      title: 'analytics.leaderboard.incTopOffers',
      hint: 'analytics.leaderboard.incTopOffersHint',
      name: 'analytics.leaderboard.incOffer',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    inc_col_waived: 'analytics.leaderboard.incColWaived',
    inc_col_pods: 'analytics.leaderboard.incColPods',
    inc_col_revenue: 'analytics.leaderboard.incColRevenue',
    inc_col_members: 'analytics.leaderboard.incColMembers',
  },
};
