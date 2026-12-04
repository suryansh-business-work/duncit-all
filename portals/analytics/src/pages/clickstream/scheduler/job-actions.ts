import type { RowMenuItem } from '@duncit/table';
import type { Translate } from '../common/format';
import type { ClickstreamJob } from './queries';

export type JobAction = 'EDIT' | 'PAUSE' | 'RESUME' | 'ENABLE' | 'DISABLE' | 'RUN' | 'DRY_RUN';

/**
 * A job's row menu: edit, pause or resume, enable or disable, run now or as a
 * dry run. A running job cannot be started again; a disabled one cannot run.
 */
export function jobMenu(job: ClickstreamJob, t: Translate, act: (job: ClickstreamJob, action: JobAction) => void): RowMenuItem[] {
  const item = (key: JobAction, label: string, extra: Partial<RowMenuItem> = {}): RowMenuItem => ({ key, label: t(label), onClick: () => act(job, key), ...extra });
  return [
    item('EDIT', 'analytics.clickstream.jobs.edit'),
    job.paused ? item('RESUME', 'analytics.clickstream.jobs.resume') : item('PAUSE', 'analytics.clickstream.jobs.pause'),
    job.enabled ? item('DISABLE', 'analytics.clickstream.jobs.disable', { destructive: true }) : item('ENABLE', 'analytics.clickstream.jobs.enable'),
    item('RUN', 'analytics.clickstream.jobs.runNow', { disabled: job.running || !job.enabled }),
    item('DRY_RUN', 'analytics.clickstream.jobs.dryRun', { disabled: job.running || !job.enabled }),
  ];
}

/** A schedule in words: every N minutes, hourly at :MM, daily at HH:mm… */
export function scheduleText(job: Pick<ClickstreamJob, 'schedule' | 'timezone'>, t: Translate): string {
  const { schedule } = job;
  const vars = { minutes: schedule.every_minutes, minute: schedule.minute, time: schedule.time_of_day, weekday: schedule.weekday, day: schedule.day_of_month, cron: schedule.cron, zone: job.timezone };
  switch (schedule.kind) {
    case 'EVERY_MINUTES':
      return t('analytics.clickstream.jobs.textEvery', { vars });
    case 'HOURLY':
      return t('analytics.clickstream.jobs.textHourly', { vars });
    case 'DAILY':
      return t('analytics.clickstream.jobs.textDaily', { vars });
    case 'WEEKLY':
      return t('analytics.clickstream.jobs.textWeekly', { vars });
    case 'MONTHLY':
      return t('analytics.clickstream.jobs.textMonthly', { vars });
    default:
      return t('analytics.clickstream.jobs.textCron', { vars });
  }
}
