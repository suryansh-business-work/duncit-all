/**
 * The Notetaker's clock: every 20 seconds it follows the meetings the bot is in
 * and sends it to the next one; notes, retention, calendar reads and the bot's
 * Google sign-in ride along.
 * Only on the scheduler leader; no-op under NODE_ENV=test.
 */
import { startClusterJob } from '@utils/clusterJob';
import { tick } from './notetaker.runner';
import { applyRetention, finishProcessing } from './notetaker.finish';
import { syncAllCalendars } from './notetaker.calendar';
import { deliverDue } from './notetaker.delivery.send';
import { notetakerSettingsService } from './notetakerSettings.service';
import { checkLoginBeforeMeetings, watchLogin } from './notetaker.alerts';

const TICK_MS = 20_000;
const CALENDAR_EVERY = 3; // ticks: every minute
const RETENTION_EVERY = 180; // ticks: every hour

let ticks = 0;

export async function runNotetakerTick(): Promise<void> {
  ticks += 1;
  await tick();
  await finishProcessing();
  await deliverDue();
  const settings = await notetakerSettingsService.get();
  if (settings.enabled) {
    if (ticks % CALENDAR_EVERY === 1) await syncAllCalendars();
    await checkLoginBeforeMeetings();
    await watchLogin(settings);
  }
  if (ticks % RETENTION_EVERY === 1) await applyRetention(settings);
}

export function startNotetakerScheduler(): () => void {
  return startClusterJob({ component: 'notetaker', operation: 'tick', firstDelayMs: 30_000, intervalMs: TICK_MS, run: runNotetakerTick });
}
