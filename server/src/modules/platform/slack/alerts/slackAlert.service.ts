import { GraphQLError } from 'graphql';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { reportCopy } from '@modules/platform/analytics/mail/analyticsMail.copy';
import { isSlackConfigured, listChannels, type SlackChannel } from '../slack.gateway';
import { SLACK_ALERT_EVENTS, eventsOf, isSlackAlertEvent, type SlackAlertEventKey, type SlackAlertPortal } from './slackAlert.events';
import { SlackAlertLogModel, SlackAlertRouteModel, type ISlackAlertLog } from './slackAlert.model';
import { notifySlackAlert } from './slackAlert.notify';

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** Slack channel ids: C… public, G… private (legacy), D… is a DM and never a target. */
const CHANNEL_ID_RE = /^[CG][A-Z0-9]{6,}$/;

export interface SlackAlertRouteInput {
  event: string;
  /** Empty turns the event's announcement off. */
  channel_id?: string | null;
}

const toLogPub = (d: ISlackAlertLog) => ({
  id: String(d._id),
  event: d.event,
  portal: d.portal,
  status: d.status,
  channel_id: d.channel_id,
  channel_name: d.channel_name,
  ts: d.ts,
  permalink: d.permalink,
  error: d.error,
  entity_id: d.entity_id,
  reference: d.reference,
  title: d.title,
  summary: d.summary,
  link_url: d.link_url,
  created_at: d.created_at.toISOString(),
});

/** Allowlists for the shared table engine (DUNCIT TABLE CONTRACT v1). */
const LOG_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['reference', 'title', 'summary', 'channel_name', 'error'],
  sortFields: {
    created_at: 'created_at',
    event: 'event',
    portal: 'portal',
    status: 'status',
    channel_name: 'channel_name',
    reference: 'reference',
  },
  filterFields: {
    event: { type: 'enum' },
    portal: { type: 'enum' },
    status: { type: 'enum' },
    channel_name: { type: 'string' },
    reference: { type: 'string' },
    error: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/**
 * The channel Reported Problems posted to before this module existed, so the
 * first read keeps announcing exactly where it did: the channel Support picked
 * on the old card, else the env fallbacks it used — or nowhere if it was off.
 */
async function legacyProblemChannel(): Promise<string> {
  const { ReportProblemConfigModel } = await import('@modules/support/feedback/feedback.model');
  const legacy = await ReportProblemConfigModel.findOne({ singleton_key: 'report_problem' })
    .select('slack_enabled slack_channel_id')
    .lean();
  if (legacy?.slack_enabled === false) return '';
  return (
    legacy?.slack_channel_id ||
    (await getRuntimeEnvValue('SLACK_FEEDBACK_CHANNEL')) ||
    (await getRuntimeEnvValue('SLACK_DEFAULT_CHANNEL')) ||
    ''
  );
}

async function seedLegacyRoutes(portal: SlackAlertPortal): Promise<void> {
  if (portal !== 'SUPPORT') return;
  const event: SlackAlertEventKey = 'SUPPORT_REPORTED_PROBLEM';
  if (await SlackAlertRouteModel.exists({ event })) return;
  const channel = await legacyProblemChannel();
  // $setOnInsert: two first reads at once both try, and only one row is written.
  await SlackAlertRouteModel.updateOne(
    { event },
    { $setOnInsert: { event, portal, channel_id: channel, channel_name: '' } },
    { upsert: true }
  );
}

async function readChannels(): Promise<{ configured: boolean; channels: SlackChannel[]; error: string }> {
  if (!(await isSlackConfigured())) return { configured: false, channels: [], error: '' };
  try {
    return { configured: true, channels: await listChannels(), error: '' };
  } catch (error) {
    return { configured: true, channels: [], error: error instanceof Error ? error.message : String(error) };
  }
}

export const slackAlertService = {
  /**
   * One portal's events, each with its picked channel, plus the channels there
   * are to pick from. A workspace that cannot be reached still returns every
   * event and its saved channel, with the reason in `error`.
   */
  async settings(portal: SlackAlertPortal) {
    await seedLegacyRoutes(portal);
    const [routes, slack] = await Promise.all([
      SlackAlertRouteModel.find({ portal }).select('event channel_id channel_name updated_at').lean(),
      readChannels(),
    ]);
    const byEvent = new Map(routes.map((r) => [r.event, r]));
    const names = new Map(slack.channels.map((c) => [c.id, c.name]));
    return {
      portal,
      slack_configured: slack.configured,
      error: slack.error,
      channels: slack.channels,
      routes: eventsOf(portal).map((event) => {
        const route = byEvent.get(event);
        const channelId = route?.channel_id ?? '';
        return {
          event,
          channel_id: channelId,
          channel_name: names.get(channelId) ?? route?.channel_name ?? '',
          updated_at: route?.updated_at ? new Date(route.updated_at).toISOString() : null,
        };
      }),
    };
  },

  /**
   * Save several events' channels in one go. Every channel must be one the bot
   * can see — the same rule the card's dropdown enforces — so a typo or an
   * MCP-supplied id cannot quietly route alerts into nowhere.
   */
  async update(portal: SlackAlertPortal, input: readonly SlackAlertRouteInput[], actorId: string | null) {
    if (!Array.isArray(input) || input.length === 0) throw badInput('Pick at least one event to save.');
    const rows = input.map((row) => {
      const event = String(row?.event ?? '').trim();
      if (!isSlackAlertEvent(event) || SLACK_ALERT_EVENTS[event].portal !== portal) {
        throw badInput(`"${event}" is not one of this console's Slack alerts.`);
      }
      const channelId = String(row?.channel_id ?? '').trim();
      if (channelId && !CHANNEL_ID_RE.test(channelId)) throw badInput('A Slack channel ID looks like C0123ABCD.');
      return { event, channelId };
    });
    if (new Set(rows.map((r) => r.event)).size !== rows.length) throw badInput('Each event can be saved only once.');

    const picked = rows.filter((r) => r.channelId);
    const names = new Map<string, string>();
    if (picked.length > 0) {
      const slack = await readChannels();
      if (!slack.configured) throw badInput('Connect Slack first: add the bot token in Tech > Environment Variables > Slack.');
      if (slack.error) throw badInput(`Slack channels could not be read: ${slack.error}`);
      for (const channel of slack.channels) names.set(channel.id, channel.name);
      const unknown = picked.find((r) => !names.has(r.channelId));
      if (unknown) throw badInput('Pick a channel the Duncit Slack bot can see.');
    }

    await SlackAlertRouteModel.bulkWrite(
      rows.map((r) => ({
        updateOne: {
          filter: { event: r.event },
          update: {
            $set: {
              portal,
              channel_id: r.channelId,
              channel_name: names.get(r.channelId) ?? '',
              updated_by: actorId,
            },
          },
          upsert: true,
        },
      }))
    );
    return this.settings(portal);
  },

  /** Post a sample for one event, so staff can see where and how it lands before a real one does. */
  async sendTest(portal: SlackAlertPortal, event: string) {
    if (!isSlackAlertEvent(event) || SLACK_ALERT_EVENTS[event].portal !== portal) {
      throw badInput(`"${event}" is not one of this console's Slack alerts.`);
    }
    const copy = await reportCopy(null);
    const outcome = await notifySlackAlert({
      event,
      entityId: '',
      reference: copy.t('email.slackAlert.testReference'),
      path: SLACK_ALERT_EVENTS[event].samplePath,
      summary: copy.t('email.slackAlert.testSummary'),
      fields: [],
    });
    if (!outcome.attempted) throw badInput('Pick and save a channel for this event first.');
    if (outcome.error) throw new GraphQLError(outcome.error, { extensions: { code: 'BAD_GATEWAY' } });
    return { ok: true, channel: outcome.channel ?? '', ts: outcome.ts ?? '' };
  },

  async logs(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<ISlackAlertLog>(
      SlackAlertLogModel,
      {},
      input,
      LOG_TABLE_CONFIG
    );
    return { rows: docs.map(toLogPub), total, page, page_size };
  },

  async logSummary() {
    const rows = await SlackAlertLogModel.aggregate<{ _id: { portal: string; status: string }; count: number }>([
      { $group: { _id: { portal: '$portal', status: '$status' }, count: { $sum: 1 } } },
    ]);
    const count = (portal: string, status: string) =>
      rows.find((r) => r._id.portal === portal && r._id.status === status)?.count ?? 0;
    return {
      total: rows.reduce((sum, r) => sum + r.count, 0),
      sent: rows.filter((r) => r._id.status === 'SENT').reduce((sum, r) => sum + r.count, 0),
      failed: rows.filter((r) => r._id.status === 'FAILED').reduce((sum, r) => sum + r.count, 0),
      support: count('SUPPORT', 'SENT') + count('SUPPORT', 'FAILED'),
      finance: count('FINANCE', 'SENT') + count('FINANCE', 'FAILED'),
      onboarding: count('ONBOARDING', 'SENT') + count('ONBOARDING', 'FAILED'),
      venues: count('VENUES', 'SENT') + count('VENUES', 'FAILED'),
    };
  },
};
