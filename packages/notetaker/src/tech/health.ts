import type { Translate } from '../i18n';
import type { NotetakerHealth } from '../operations';

export interface HealthTile {
  key: string;
  label: string;
  value: string;
  /** Set when the value needs a look: the worker is down, the engine paused, a meeting failed. */
  tone?: 'warning' | 'error';
}

/** The bot's Google sign-in, in words; only a lost one needs a look. */
const LOGIN: Record<string, { key: string; tone?: HealthTile['tone'] }> = {
  SIGNED_IN: { key: 'loginSignedIn' },
  LOGIN_REQUIRED: { key: 'loginRequired', tone: 'error' },
  VERIFICATION_REQUIRED: { key: 'loginVerification', tone: 'error' },
};

const ONE_DECIMAL = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const MONEY = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 });

/**
 * The Tech console's health cards, as label/value pairs. A figure the worker
 * did not report reads "Not reported", never 0.
 */
export function healthTiles(health: NotetakerHealth, t: Translate): HealthTile[] {
  const percent = (value: number | null | undefined) => (value == null ? t('notetaker.tech.health.unknown') : t('notetaker.tech.health.percent', { vars: { value: ONE_DECIMAL.format(value) } }));
  const gb = (value: number | null | undefined) => (value == null ? t('notetaker.tech.health.unknown') : t('notetaker.tech.health.gb', { vars: { value: ONE_DECIMAL.format(value) } }));
  let worker = t('notetaker.tech.health.reachable');
  if (!health.worker_configured) worker = t('notetaker.tech.health.notConfigured');
  else if (!health.worker_reachable) worker = [t('notetaker.tech.health.unreachable'), health.worker_error].filter(Boolean).join(': ');
  const queue = health.queue.filter((row) => row.count > 0);
  const login = LOGIN[health.login_state] ?? { key: 'loginUnknown' };
  return [
    { key: 'worker', label: t('notetaker.tech.health.worker'), value: worker, tone: health.worker_configured && health.worker_reachable ? undefined : 'error' },
    { key: 'login', label: t('notetaker.tech.health.login'), value: t(`notetaker.tech.health.${login.key}`), tone: login.tone },
    { key: 'active', label: t('notetaker.tech.health.active'), value: t('notetaker.tech.health.activeValue', { vars: { active: health.worker_active, max: health.worker_max } }) },
    {
      key: 'state',
      label: t('notetaker.tech.health.state'),
      value: health.paused ? [t('notetaker.tech.health.paused'), health.pause_reason].filter(Boolean).join(': ') : t('notetaker.tech.health.running'),
      tone: health.paused ? 'warning' : undefined,
    },
    { key: 'workerCpu', label: t('notetaker.tech.health.workerCpu'), value: percent(health.worker_cpu_percent) },
    { key: 'workerMemory', label: t('notetaker.tech.health.workerMemory'), value: percent(health.worker_memory_percent) },
    { key: 'workerDisk', label: t('notetaker.tech.health.workerDisk'), value: gb(health.worker_disk_free_gb) },
    { key: 'hostCpu', label: t('notetaker.tech.health.hostCpu'), value: percent(health.host_cpu_percent) },
    { key: 'hostMemory', label: t('notetaker.tech.health.hostMemory'), value: percent(health.host_memory_percent) },
    { key: 'hostDisk', label: t('notetaker.tech.health.hostDisk'), value: gb(health.host_disk_free_gb) },
    {
      key: 'queue',
      label: t('notetaker.tech.health.queue'),
      value: queue.length ? queue.map((row) => `${t(`notetaker.status.${row.status}`)}: ${row.count}`).join(' · ') : t('notetaker.tech.health.queueEmpty'),
    },
    { key: 'meetingsToday', label: t('notetaker.tech.health.meetingsToday'), value: String(health.meetings_today) },
    { key: 'failedToday', label: t('notetaker.tech.health.failedToday'), value: String(health.failed_today), tone: health.failed_today > 0 ? 'warning' : undefined },
    { key: 'aiCost', label: t('notetaker.tech.health.aiCost'), value: t('notetaker.tech.health.usd', { vars: { value: MONEY.format(health.ai_cost_today_usd) } }) },
  ];
}
