import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';

/**
 * Announce a NEW Chat with Us conversation on Support's chat channel.
 *
 * Only a new session — not every message — so the channel hears "someone wants
 * to talk" once. The link opens the Live Chat page on that conversation
 * (`?session=`), which the page reads to select it.
 */
export function announceChat(
  pub: { id: string; ticket_no: string; user?: { name?: string | null; phone?: string | null } | null },
  firstMessage: string | null | undefined
): void {
  queueSlackAlert({
    event: 'SUPPORT_CHAT',
    entityId: pub.id,
    reference: pub.ticket_no,
    path: '/live-chat',
    query: { session: pub.id },
    summary: (firstMessage ?? '').trim(),
    fields: [
      { label: 'email.slackAlert.field.user', value: pub.user?.name },
      { label: 'email.slackAlert.field.phone', value: pub.user?.phone },
    ],
  });
}
