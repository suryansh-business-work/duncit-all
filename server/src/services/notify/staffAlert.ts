import { logs } from '@observability/log';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { UserModel } from '@modules/access/user/user.model';
import { slackService } from '@modules/platform/slack/slack.service';
import { routeFor } from '@modules/platform/slack/alerts/slackAlert.notify';
import { announceRefundRefused } from '@modules/finance/finance/finance.slack';
import { sendEmail } from '@services/email/email.service';

/**
 * The internal desks that must hear about something the moment it happens.
 *
 * Grievances and content reports carry legal response deadlines, and a refund
 * the gateway refused leaves a customer short of money — yet every one of them
 * was recorded silently, waiting for somebody to open the right console. Each
 * desk is its managers' inboxes plus a Slack channel set under Tech >
 * Environment > Slack (falling back to the default channel).
 *
 * Staff alerts are never WhatsApp: a work alert on a personal phone number is
 * not a channel staff signed up for.
 */
export type StaffDesk = 'FINANCE' | 'LEGAL' | 'STORE';

const DESKS: Record<StaffDesk, { role: string; channelKey: string | null }> = {
  FINANCE: { role: 'FINANCE_MANAGER', channelKey: 'SLACK_FINANCE_CHANNEL' },
  LEGAL: { role: 'LEGAL_MANAGER', channelKey: 'SLACK_LEGAL_CHANNEL' },
  // The pet store's own operators. No channel of its own: the default one hears it.
  STORE: { role: 'ECOMM_STORE_MANAGER', channelKey: null },
};

export interface StaffAlert {
  desk: StaffDesk;
  /** One line: what happened, with its reference. */
  title: string;
  /** The facts a manager needs to act, one per line. */
  lines: readonly string[];
  /**
   * A refund the gateway refused. When Finance has picked a channel for that
   * alert (Finance > Settings > Slack alerts) it goes there as the full post with
   * a link; otherwise it goes to the desk channel exactly as before.
   */
  refusedRefund?: RefusedRefund;
}

export interface RefusedRefund {
  entityId: string;
  reference: string;
  /** The Finance page it is retried from. */
  path: string;
  amount: number;
  reason: string;
  name?: string | null;
}

async function mailManagers(alert: StaffAlert): Promise<void> {
  const managers = await UserModel.find({
    'metadata.role_keys': DESKS[alert.desk].role,
    'metadata.status': 'ACTIVE',
  })
    .select('auth.email profile.first_name')
    .lean();
  for (const manager of managers) {
    const to = String(manager.auth?.email ?? '');
    if (!to) continue;
    // eslint-disable-next-line no-await-in-loop -- a handful of managers, one send each
    await sendEmail({
      to,
      subject: alert.title,
      template: 'staff-alert',
      category: 'internal',
      vars: {
        name: String(manager.profile?.first_name ?? '') || 'there',
        title: alert.title,
        // One line in the email's details row; Slack below gets one per line.
        details: alert.lines.join(' | '),
      },
    });
  }
}

async function postToDesk(alert: StaffAlert): Promise<void> {
  if (!(await slackService.configured())) return;
  if (alert.refusedRefund && (await routeFor('FINANCE_REFUND_REFUSED'))) {
    announceRefundRefused(alert.refusedRefund);
    return;
  }
  const { channelKey } = DESKS[alert.desk];
  const channel =
    (channelKey && (await getRuntimeEnvValue(channelKey))) || (await getRuntimeEnvValue('SLACK_DEFAULT_CHANNEL'));
  if (!channel) return;
  await slackService.send({ channel, text: [`*${alert.title}*`, ...alert.lines].join('\n') });
}

/** Tell a desk. Never throws: whatever triggered it is already saved. */
export async function alertStaff(alert: StaffAlert): Promise<void> {
  const results = await Promise.allSettled([mailManagers(alert), postToDesk(alert)]);
  for (const result of results) {
    if (result.status === 'rejected') {
      logs.server.warn('staff-alert', alert.desk, { error: result.reason, title: alert.title });
    }
  }
}
