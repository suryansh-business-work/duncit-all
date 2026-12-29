import { enqueue, startWorker } from '@config/queue';
import { logs } from '@observability/log';
import { appDateTime } from '@utils/app-time';
import { consoleUrl } from '@modules/platform/portalMode/portalMode.links';
import { reportCopy } from '@modules/platform/analytics/mail/analyticsMail.copy';
import { isSlackConfigured, postMessage } from '../slack.gateway';
import { messagePermalink } from '../slack.admin.gateway';
import { SLACK_ALERT_EVENTS, type SlackAlertEventKey, type SlackAlertPortal } from './slackAlert.events';
import { buildSlackAlertMessage, type SlackAlertField } from './slackAlert.message';
import { SlackAlertLogModel, SlackAlertRouteModel } from './slackAlert.model';

/** What a module hands over once its record is SAVED. */
export interface SlackAlertNotice {
  event: SlackAlertEventKey;
  entityId: string;
  reference: string;
  /** The portal page for this record, e.g. `/tickets/<id>`. */
  path: string;
  /** Appended after the path — consoleUrl sets the pathname only. */
  query?: Readonly<Record<string, string>>;
  summary?: string | null;
  fields?: readonly SlackAlertField[];
  at?: Date;
  /**
   * Post at most once per record for this event. For flows a sweep or a retried
   * webhook can run again (a failed booking, a reversed payout): the second run
   * finds the first post in the log and stays quiet.
   */
  once?: boolean;
}

export interface SlackAlertOutcome {
  /** False when no channel is picked or Slack is not connected: nothing was tried. */
  attempted: boolean;
  ts?: string;
  channel?: string;
  error?: string;
}

const SUMMARY_LOG_MAX = 500;

/** The PORTAL_REGISTRY key of each console a post links into. */
const CONSOLE_KEY: Readonly<Record<SlackAlertPortal, string>> = {
  SUPPORT: 'support',
  FINANCE: 'finance',
  ONBOARDING: 'onboarding',
  VENUES: 'venues',
};

/** The full portal URL a post links to. Exported for the tests and the logs page. */
export function alertLink(notice: Pick<SlackAlertNotice, 'event' | 'path' | 'query'>): string {
  const portal = CONSOLE_KEY[SLACK_ALERT_EVENTS[notice.event].portal];
  const base = consoleUrl(portal, notice.path);
  // Both consoles are in PORTAL_REGISTRY; an unregistered one gets the bare path rather than a guessed host.
  if (!base) return notice.path;
  const url = new URL(base);
  for (const [key, value] of Object.entries(notice.query ?? {})) url.searchParams.set(key, value);
  return url.toString();
}

/** The picked channel for an event, or null when it is not announced. */
export async function routeFor(event: SlackAlertEventKey) {
  const route = await SlackAlertRouteModel.findOne({ event }).select('channel_id channel_name').lean();
  return route?.channel_id ? route : null;
}

async function permalinkOf(channel: string, ts: string): Promise<string> {
  try {
    return await messagePermalink(channel, ts);
  } catch {
    // The post is already in the channel; a missing link only costs the log row a shortcut.
    return '';
  }
}

/**
 * Announce a saved record on the channel picked for its event, and log the try.
 *
 * Never throws. Every caller has already written its record, and a Slack outage
 * must never fail a ticket, an SOS or a withdrawal request. No channel picked
 * means the event is off: nothing is sent and nothing is logged.
 */
export async function notifySlackAlert(notice: SlackAlertNotice): Promise<SlackAlertOutcome> {
  try {
    const route = await routeFor(notice.event);
    if (!route || !(await isSlackConfigured())) return { attempted: false };
    if (notice.once && (await SlackAlertLogModel.exists({ event: notice.event, entity_id: notice.entityId, status: 'SENT' }))) {
      return { attempted: false };
    }
    const linkUrl = alertLink(notice);
    const message = buildSlackAlertMessage(
      {
        event: notice.event,
        reference: notice.reference,
        summary: notice.summary ?? '',
        fields: notice.fields ?? [],
        linkUrl,
        when: appDateTime(notice.at ?? new Date()),
      },
      await reportCopy(null)
    );
    const base = {
      event: notice.event,
      portal: SLACK_ALERT_EVENTS[notice.event].portal,
      channel_id: route.channel_id,
      channel_name: route.channel_name,
      entity_id: notice.entityId,
      reference: notice.reference,
      title: message.title,
      summary: (notice.summary ?? '').slice(0, SUMMARY_LOG_MAX),
      link_url: linkUrl,
    };
    try {
      const sent = await postMessage({
        channel: route.channel_id,
        text: message.text,
        blocks: message.blocks,
        unfurl_links: false,
        unfurl_media: false,
      });
      const permalink = await permalinkOf(sent.channel, sent.ts);
      await SlackAlertLogModel.create({ ...base, status: 'SENT', ts: sent.ts, permalink });
      return { attempted: true, ts: sent.ts, channel: sent.channel };
    } catch (error_) {
      const error = error_ instanceof Error ? error_.message : String(error_);
      await SlackAlertLogModel.create({ ...base, status: 'FAILED', error });
      logs.server.warn('slack-alert', notice.event, { error, reference: notice.reference });
      return { attempted: true, error };
    }
  } catch (error) {
    logs.server.warn('slack-alert', 'notify', { error, event: notice.event, reference: notice.reference });
    return { attempted: false, error: error instanceof Error ? error.message : String(error) };
  }
}

const ALERT_QUEUE = 'slack-alert';

/** A queued notice: the moment travels as text, and is the moment it was raised. */
type AlertJob = Omit<SlackAlertNotice, 'at'> & { at: string };

/**
 * Fire and forget, for callers that must not wait on Slack. With the job queue
 * up, an alert survives a restart and a failed post is tried again.
 */
export function queueSlackAlert(notice: SlackAlertNotice): void {
  const job: AlertJob = { ...notice, at: (notice.at ?? new Date()).toISOString() };
  enqueue<AlertJob>(ALERT_QUEUE, [{ name: notice.event, data: job }])
    .then((queued) => (queued ? undefined : notifySlackAlert(notice)))
    .catch((error: unknown) => logs.server.error('slack-alert', 'queue', { error, event: notice.event }));
}

/** One queued alert. Throwing is what makes the queue try a failed post again. */
export async function deliverSlackAlert({ at, ...notice }: AlertJob): Promise<void> {
  const outcome = await notifySlackAlert({ ...notice, at: new Date(at) });
  if (outcome.attempted && outcome.error) throw new Error(outcome.error);
}

/** Consume the alert queue in this process (a no-op without REDIS_QUEUE_URL). */
export function startSlackAlertWorker(): void {
  startWorker<AlertJob>(ALERT_QUEUE, (job) => deliverSlackAlert(job.data));
}
