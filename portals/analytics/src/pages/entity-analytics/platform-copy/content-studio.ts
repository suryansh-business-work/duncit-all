import type { PageCopy } from './types';

/**
 * Content Studio: what Marketing makes. Reels are named by the data; export
 * steps, banner sizes, image kinds, promotion steps and regions are named here.
 */
export const CONTENT_STUDIO_COPY: PageCopy = {
  kpis: {
    cst_reels: { title: 'analytics.kpi.cstReels', hint: 'analytics.kpi.cstReelsHint' },
    cst_reels_posted: { title: 'analytics.kpi.cstReelsPosted', hint: 'analytics.kpi.cstReelsPostedHint' },
    cst_reel_views: { title: 'analytics.kpi.cstReelViews', hint: 'analytics.kpi.cstReelViewsHint' },
    cst_exports: { title: 'analytics.kpi.cstExports', hint: 'analytics.kpi.cstExportsHint' },
    cst_export_success: { title: 'analytics.kpi.cstExportSuccess', hint: 'analytics.kpi.cstExportSuccessHint' },
    cst_export_time: { title: 'analytics.kpi.cstExportTime', hint: 'analytics.kpi.cstExportTimeHint' },
    cst_banners: { title: 'analytics.kpi.cstBanners', hint: 'analytics.kpi.cstBannersHint' },
    cst_media_added: { title: 'analytics.kpi.cstMediaAdded', hint: 'analytics.kpi.cstMediaAddedHint' },
    cst_promos: { title: 'analytics.kpi.cstPromos', hint: 'analytics.kpi.cstPromosHint' },
    cst_promo_bookings: { title: 'analytics.kpi.cstPromoBookings', hint: 'analytics.kpi.cstPromoBookingsHint' },
    cst_promo_revenue: { title: 'analytics.kpi.cstPromoRevenue', hint: 'analytics.kpi.cstPromoRevenueHint' },
    cst_looks_scheduled: { title: 'analytics.kpi.cstLooksScheduled', hint: 'analytics.kpi.cstLooksScheduledHint' },
  },
  trends: {
    cst_made: { title: 'analytics.trend.cstMade', hint: 'analytics.trend.cstMadeHint' },
    cst_export_results: { title: 'analytics.trend.cstExportResults', hint: 'analytics.trend.cstExportResultsHint' },
    cst_promotions: { title: 'analytics.trend.cstPromotions', hint: 'analytics.trend.cstPromotionsHint' },
  },
  series: {
    cst_exports_ready: 'analytics.series.cstExportsReady',
    cst_exports_failed: 'analytics.series.cstExportsFailed',
  },
  breakdowns: {
    cst_exports_by_status: 'analytics.breakdown.cstExportsByStatus',
    cst_exports_by_engine: 'analytics.breakdown.cstExportsByEngine',
    cst_banners_by_size: 'analytics.breakdown.cstBannersBySize',
    cst_media_by_kind: 'analytics.breakdown.cstMediaByKind',
    cst_promos_by_status: 'analytics.breakdown.cstPromosByStatus',
    cst_looks_by_region: 'analytics.breakdown.cstLooksByRegion',
  },
  slices: {
    cst_exports_by_status: {
      QUEUED: 'analytics.slice.cstQueued',
      RENDERING: 'analytics.slice.cstRendering',
      UPLOADING: 'analytics.slice.cstUploading',
      READY: 'analytics.slice.cstReady',
      FAILED: 'analytics.slice.cstFailed',
      CANCELLED: 'analytics.slice.cstCancelled',
    },
    cst_exports_by_engine: {
      BROWSER: 'analytics.slice.cstBrowser',
      CLOUD: 'analytics.slice.cstCloud',
    },
    cst_banners_by_size: {
      PORTRAIT: 'analytics.slice.cstPortrait',
      SQUARE: 'analytics.slice.cstSquare',
      STORY: 'analytics.slice.cstStory',
      LANDSCAPE: 'analytics.slice.cstLandscape',
    },
    cst_media_by_kind: {
      LOGO: 'analytics.slice.cstLogo',
      BACKGROUND: 'analytics.slice.cstBackground',
      PHOTO: 'analytics.slice.cstPhoto',
      STICKER: 'analytics.slice.cstSticker',
      VIDEO: 'analytics.slice.cstVideo',
      AUDIO: 'analytics.slice.cstAudio',
    },
    cst_promos_by_status: {
      PLANNED: 'analytics.slice.cstPlanned',
      BANNER_READY: 'analytics.slice.cstBannerReady',
      SCHEDULED: 'analytics.slice.cstScheduled',
      PUBLISHED: 'analytics.slice.cstPublished',
      SKIPPED: 'analytics.slice.cstSkipped',
      FAILED: 'analytics.slice.cstPromoFailed',
      CANCELLED: 'analytics.slice.cstPromoCancelled',
    },
    cst_looks_by_region: {
      INDIAN: 'analytics.slice.cstIndian',
      NATIONAL: 'analytics.slice.cstNational',
      WESTERN: 'analytics.slice.cstWestern',
      GLOBAL: 'analytics.slice.cstGlobal',
      CUSTOM: 'analytics.slice.cstCustom',
    },
  },
  leaderboards: {
    cst_top_reels: {
      title: 'analytics.leaderboard.cstTopReels',
      hint: 'analytics.leaderboard.cstTopReelsHint',
      name: 'analytics.leaderboard.cstReel',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    cst_reel_networks: 'analytics.leaderboard.cstReelNetworks',
    cst_reel_views: 'analytics.leaderboard.cstReelViews',
    cst_reel_engagement: 'analytics.leaderboard.cstReelEngagement',
  },
};
