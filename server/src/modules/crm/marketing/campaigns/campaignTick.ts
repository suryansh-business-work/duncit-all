import { startClusterJob, type ClusterJob } from '@utils/clusterJob';
import { EmailCampaignRecipientModel, type EmailCampaignRecipientDoc } from '../emailCampaignRecipient.model';
import { MarketingCampaignModel } from '../marketing.model';
import { WaCampaignModel } from '../waCampaign.model';
import { WaCampaignRecipientModel, type WaCampaignRecipientDoc } from '../waCampaignRecipient.model';
import { AppCampaignModel } from './app/appCampaign.model';
import { AppRecipientModel, type AppRecipientDoc } from './app/appCampaignRecipient.model';
import { runAppEngine } from './app/app.engine';
import { refreshConversions, type ConversionSource } from './campaignConversions';
import { runEngineTick } from './campaignEngine';
import { emailEngine } from './email/email.engine';
import { SOCIAL_TICK_MS, runSocialTick } from './social/social.tick';
import { whatsappEngine } from './whatsapp/whatsapp.engine';
import { syncOutcomes } from './whatsapp/whatsapp.outcomes';
import { watchHealth } from '@modules/platform/whatsapp/delivery/delivery.health';
import { reconcileDue } from '@modules/platform/whatsapp/delivery/delivery.reconcile';

/**
 * The clocks behind campaigns. One process in the cluster runs them, and a run
 * never overlaps itself (utils/clusterJob.ts); none starts under a test.
 */

const SECOND_MS = 1_000;
const HOUR_MS = 60 * 60 * SECOND_MS;

export const EMAIL_TICK_MS = 10 * SECOND_MS;
export const WHATSAPP_TICK_MS = 10 * SECOND_MS;
export const APP_TICK_MS = 10 * SECOND_MS;

export const runEmailTick = (now = new Date()): Promise<void> => runEngineTick(emailEngine, EMAIL_TICK_MS, now);
export const runWhatsappTick = (now = new Date()): Promise<void> => runEngineTick(whatsappEngine, WHATSAPP_TICK_MS, now);
export const runAppTick = (now = new Date()): Promise<void> => runAppEngine(APP_TICK_MS, now);

const emailClicks: ConversionSource<EmailCampaignRecipientDoc> = {
  campaigns: MarketingCampaignModel as unknown as ConversionSource<unknown>['campaigns'],
  rows: EmailCampaignRecipientModel as unknown as ConversionSource<unknown>['rows'],
  toClicker: (row) => ({ row_id: row._id, person_type: row.person_type, person_id: row.person_id, clicked_at: row.clicked_at as Date }),
};

const whatsappClicks: ConversionSource<WaCampaignRecipientDoc> = {
  campaigns: WaCampaignModel as unknown as ConversionSource<unknown>['campaigns'],
  rows: WaCampaignRecipientModel as unknown as ConversionSource<unknown>['rows'],
  toClicker: (row) => ({ row_id: row._id, person_type: row.person_type ?? 'CONTACT', person_id: row.person_id, clicked_at: row.clicked_at as Date }),
};

/** Whoever followed an app campaign's link was signed in to the account it reached, lead or not. */
const appClicks: ConversionSource<AppRecipientDoc> = {
  campaigns: AppCampaignModel as unknown as ConversionSource<unknown>['campaigns'],
  rows: AppRecipientModel as unknown as ConversionSource<unknown>['rows'],
  toClicker: (row) => ({ row_id: row._id, person_type: 'USER', person_id: row.user_id, clicked_at: row.clicked_at as Date }),
};

export async function runConversionTick(now = new Date()): Promise<void> {
  await refreshConversions(emailClicks, now);
  await refreshConversions(whatsappClicks, now);
  await refreshConversions(appClicks, now);
}

/** A campaign the engine before this one left half-sent: nobody knows who got it, so it is over rather than sent again. */
export async function closeOrphans(now = new Date()): Promise<number> {
  const orphan = { status: 'SENDING', engine: null, updated_at: { $lt: new Date(now.getTime() - HOUR_MS) } };
  const over = { $set: { status: 'FAILED', error: 'Interrupted by a server restart' } };
  const [email, whatsapp] = await Promise.all([MarketingCampaignModel.updateMany(orphan, over), WaCampaignModel.updateMany(orphan, over)]);
  return email.modifiedCount + whatsapp.modifiedCount;
}

const JOBS: readonly Omit<ClusterJob, 'component'>[] = [
  { operation: 'email', firstDelayMs: 40 * SECOND_MS, intervalMs: EMAIL_TICK_MS, run: () => runEmailTick() },
  { operation: 'whatsapp', firstDelayMs: 45 * SECOND_MS, intervalMs: WHATSAPP_TICK_MS, run: () => runWhatsappTick() },
  { operation: 'app', firstDelayMs: 50 * SECOND_MS, intervalMs: APP_TICK_MS, run: () => runAppTick() },
  { operation: 'whatsappOutcomes', firstDelayMs: 3 * 60 * SECOND_MS, intervalMs: 2 * 60 * SECOND_MS, run: () => syncOutcomes() },
  // Automatic, test and one-time-code messages nobody has heard back about: asked of AiSensy, never resent.
  { operation: 'whatsappDelivery', firstDelayMs: 4 * 60 * SECOND_MS, intervalMs: 5 * 60 * SECOND_MS, run: () => reconcileDue() },
  // Delivery tracking's own health: one error log when a check turns FAIL, for the log pipeline's alerts.
  { operation: 'whatsappDeliveryHealth', firstDelayMs: 6 * 60 * SECOND_MS, intervalMs: 15 * 60 * SECOND_MS, run: () => watchHealth() },
  { operation: 'social', firstDelayMs: 90 * SECOND_MS, intervalMs: SOCIAL_TICK_MS, run: () => runSocialTick() },
  { operation: 'conversions', firstDelayMs: 5 * 60 * SECOND_MS, intervalMs: HOUR_MS / 4, run: () => runConversionTick() },
  { operation: 'orphans', firstDelayMs: 2 * 60 * SECOND_MS, intervalMs: HOUR_MS, run: () => closeOrphans() },
];

export function startCampaignJobs(): () => void {
  const stops = JOBS.map((job) => startClusterJob({ component: 'campaigns', ...job }));
  return () => {
    for (const stop of stops) stop();
  };
}
