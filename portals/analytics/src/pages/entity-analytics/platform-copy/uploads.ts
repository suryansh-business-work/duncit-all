import type { PageCopy } from './types';

/**
 * Platform > Uploads. Origins are named by the data; kinds, stores, apps, sources
 * and outcomes are named here.
 */
export const UPLOADS_COPY: PageCopy = {
  kpis: {
    upl_files: { title: 'analytics.kpi.uplFiles', hint: 'analytics.kpi.uplFilesHint' },
    upl_bytes: { title: 'analytics.kpi.uplBytes', hint: 'analytics.kpi.uplBytesHint' },
    upl_vps_share: { title: 'analytics.kpi.uplVpsShare', hint: 'analytics.kpi.uplVpsShareHint' },
    upl_uploaded: { title: 'analytics.kpi.uplUploaded', hint: 'analytics.kpi.uplUploadedHint' },
    upl_uploaded_bytes: { title: 'analytics.kpi.uplUploadedBytes', hint: 'analytics.kpi.uplUploadedBytesHint' },
    upl_avg_size: { title: 'analytics.kpi.uplAvgSize', hint: 'analytics.kpi.uplAvgSizeHint' },
    upl_uploaders: { title: 'analytics.kpi.uplUploaders', hint: 'analytics.kpi.uplUploadersHint' },
    upl_deleted: { title: 'analytics.kpi.uplDeleted', hint: 'analytics.kpi.uplDeletedHint' },
    upl_sessions_failed: { title: 'analytics.kpi.uplSessionsFailed', hint: 'analytics.kpi.uplSessionsFailedHint' },
  },
  trends: {
    upl_activity: { title: 'analytics.trend.uplActivity', hint: 'analytics.trend.uplActivityHint' },
    upl_volume: { title: 'analytics.trend.uplVolume', hint: 'analytics.trend.uplVolumeHint' },
    upl_stores: { title: 'analytics.trend.uplStores', hint: 'analytics.trend.uplStoresHint' },
  },
  series: {
    upl_to_imagekit: 'analytics.series.uplToImagekit',
    upl_to_vps: 'analytics.series.uplToVps',
  },
  breakdowns: {
    upl_by_kind: 'analytics.breakdown.uplByKind',
    upl_by_store: 'analytics.breakdown.uplByStore',
    upl_by_surface: 'analytics.breakdown.uplBySurface',
    upl_by_source: 'analytics.breakdown.uplBySource',
    upl_sessions: 'analytics.breakdown.uplSessions',
    upl_relocations: 'analytics.breakdown.uplRelocations',
  },
  slices: {
    upl_by_kind: {
      IMAGE: 'analytics.slice.uplImage',
      VIDEO: 'analytics.slice.uplVideo',
      AUDIO: 'analytics.slice.uplAudio',
      DOCUMENT: 'analytics.slice.uplDocument',
      ARCHIVE: 'analytics.slice.uplArchive',
      OTHER: 'analytics.slice.uplOther',
    },
    upl_by_store: {
      IMAGEKIT: 'analytics.slice.uplImagekit',
      VPS: 'analytics.slice.uplVps',
    },
    upl_by_surface: {
      PORTALS: 'analytics.slice.uplPortals',
      MOBILE: 'analytics.slice.uplMobile',
      MWEB: 'analytics.slice.uplMweb',
      MCP: 'analytics.slice.uplMcpApp',
      SYSTEM: 'analytics.slice.uplSystem',
    },
    upl_by_source: {
      UPLOAD: 'analytics.slice.uplUpload',
      IMPORT: 'analytics.slice.uplImport',
      REEL_EXPORT: 'analytics.slice.uplReelExport',
      APP_BUILD: 'analytics.slice.uplAppBuild',
      MCP: 'analytics.slice.uplMcpSource',
      BACKFILL: 'analytics.slice.uplBackfill',
    },
    upl_sessions: {
      OPEN: 'analytics.slice.uplOpen',
      PROCESSING: 'analytics.slice.uplProcessing',
      COMPLETED: 'analytics.slice.uplCompleted',
      FAILED: 'analytics.slice.uplFailed',
      CANCELLED: 'analytics.slice.uplCancelled',
    },
    upl_relocations: {
      PENDING: 'analytics.slice.uplMovePending',
      DONE: 'analytics.slice.uplMoved',
      IN_PLACE: 'analytics.slice.uplInPlace',
      SHARED: 'analytics.slice.uplShared',
      FAILED: 'analytics.slice.uplMoveFailed',
      ROLLED_BACK: 'analytics.slice.uplRolledBack',
    },
  },
  leaderboards: {
    upl_origins: {
      title: 'analytics.leaderboard.uplOrigins',
      hint: 'analytics.leaderboard.uplOriginsHint',
      name: 'analytics.leaderboard.uplOrigin',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    upl_uploaded: 'analytics.leaderboard.uplUploaded',
    upl_uploaded_bytes: 'analytics.leaderboard.uplUploadedBytes',
    upl_images: 'analytics.leaderboard.uplImages',
    upl_videos: 'analytics.leaderboard.uplVideos',
    upl_deleted_since: 'analytics.leaderboard.uplDeletedSince',
  },
};
