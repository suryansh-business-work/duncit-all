import type { PageCopy } from './types';

/**
 * Platform > Background Jobs. People are named by the data; kinds of job and
 * outcomes are named here.
 */
export const BACKGROUND_JOBS_COPY: PageCopy = {
  kpis: {
    job_running: { title: 'analytics.kpi.jobRunning', hint: 'analytics.kpi.jobRunningHint' },
    job_finished: { title: 'analytics.kpi.jobFinished', hint: 'analytics.kpi.jobFinishedHint' },
    job_failed: { title: 'analytics.kpi.jobFailed', hint: 'analytics.kpi.jobFailedHint' },
    job_run_time: { title: 'analytics.kpi.jobRunTime', hint: 'analytics.kpi.jobRunTimeHint' },
    job_backups: { title: 'analytics.kpi.jobBackups', hint: 'analytics.kpi.jobBackupsHint' },
    job_backup_success: { title: 'analytics.kpi.jobBackupSuccess', hint: 'analytics.kpi.jobBackupSuccessHint' },
    job_backup_age: { title: 'analytics.kpi.jobBackupAge', hint: 'analytics.kpi.jobBackupAgeHint' },
    job_backup_size: { title: 'analytics.kpi.jobBackupSize', hint: 'analytics.kpi.jobBackupSizeHint' },
    job_backup_time: { title: 'analytics.kpi.jobBackupTime', hint: 'analytics.kpi.jobBackupTimeHint' },
    job_clones: { title: 'analytics.kpi.jobClones', hint: 'analytics.kpi.jobClonesHint' },
    job_clones_failed: { title: 'analytics.kpi.jobClonesFailed', hint: 'analytics.kpi.jobClonesFailedHint' },
    job_restores: { title: 'analytics.kpi.jobRestores', hint: 'analytics.kpi.jobRestoresHint' },
  },
  trends: {
    job_backups: { title: 'analytics.trend.jobBackups', hint: 'analytics.trend.jobBackupsHint' },
    job_backup_sizes: { title: 'analytics.trend.jobBackupSizes', hint: 'analytics.trend.jobBackupSizesHint' },
    job_copies: { title: 'analytics.trend.jobCopies', hint: 'analytics.trend.jobCopiesHint' },
  },
  series: {
    job_backups_succeeded: 'analytics.series.jobBackupsSucceeded',
    job_backups_failed: 'analytics.series.jobBackupsFailed',
    job_avg_backup_size: 'analytics.series.jobAvgBackupSize',
  },
  breakdowns: {
    job_by_kind: 'analytics.breakdown.jobByKind',
    job_by_status: 'analytics.breakdown.jobByStatus',
    job_backup_status: 'analytics.breakdown.jobBackupStatus',
    job_backup_trigger: 'analytics.breakdown.jobBackupTrigger',
    job_clone_status: 'analytics.breakdown.jobCloneStatus',
  },
  slices: {
    job_by_kind: {
      BULK_DELETE: 'analytics.slice.jobBulkDelete',
      AI_TRANSLATE: 'analytics.slice.jobTranslate',
      MEDIA_ORGANIZE: 'analytics.slice.jobMediaOrganize',
      EMAIL_VERIFY: 'analytics.slice.jobEmailVerify',
      LEAD_QUALITY_RECALC: 'analytics.slice.jobLeadQuality',
      LEAD_DISCOVERY: 'analytics.slice.jobLeadDiscovery',
      CLICKSTREAM_DELETE: 'analytics.slice.jobClickstreamDelete',
      STRATEGIC_RESEARCH: 'analytics.slice.jobStrategicResearch',
    },
    job_by_status: {
      RUNNING: 'analytics.slice.jobRunning',
      COMPLETED: 'analytics.slice.jobCompleted',
      FAILED: 'analytics.slice.jobFailed',
      CANCELLED: 'analytics.slice.jobCancelled',
    },
    job_backup_status: {
      RUNNING: 'analytics.slice.jobBackupRunning',
      SUCCEEDED: 'analytics.slice.jobBackupSucceeded',
      FAILED: 'analytics.slice.jobBackupFailed',
    },
    job_backup_trigger: {
      SCHEDULED: 'analytics.slice.jobScheduled',
      MANUAL: 'analytics.slice.jobManual',
      UPLOADED: 'analytics.slice.jobUploaded',
    },
    job_clone_status: {
      RUNNING: 'analytics.slice.jobCloneRunning',
      SUCCEEDED: 'analytics.slice.jobCloneSucceeded',
      FAILED: 'analytics.slice.jobCloneFailed',
    },
  },
  leaderboards: {
    job_people: {
      title: 'analytics.leaderboard.jobPeople',
      hint: 'analytics.leaderboard.jobPeopleHint',
      name: 'analytics.leaderboard.jobPerson',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    job_started: 'analytics.leaderboard.jobStarted',
    job_completed: 'analytics.leaderboard.jobCompleted',
    job_failed: 'analytics.leaderboard.jobFailed',
    job_rows: 'analytics.leaderboard.jobRows',
    job_run_time: 'analytics.leaderboard.jobRunTime',
  },
};
