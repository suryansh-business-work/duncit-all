import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';
import { ticketNo } from '@microservices/chat/support/unifiedTickets.service';

/** The parts of a just-created support ticket the Slack post reads. */
interface NewTicket {
  _id: unknown;
  subject: string;
  category?: string | null;
  priority?: string | null;
  source?: string | null;
  guest_name?: string | null;
  guest_email?: string | null;
  pod_title?: string | null;
  messages?: ReadonlyArray<{ body_text?: string | null }>;
}

/**
 * Announce a new ticket on Support's tickets channel, whichever door it came in
 * by — the app, the website contact form, the pet store or an inbound email.
 * Fire and forget: the ticket is saved before this is called.
 */
export function announceTicket(doc: NewTicket, who?: { name?: string | null; email?: string | null; phone?: string | null }): void {
  const id = String(doc._id);
  queueSlackAlert({
    event: 'SUPPORT_TICKET',
    entityId: id,
    reference: ticketNo('ST', id),
    path: `/tickets/${id}`,
    summary: [doc.subject, doc.messages?.[0]?.body_text].filter(Boolean).join('\n\n'),
    fields: [
      { label: 'email.slackAlert.field.user', value: who?.name || doc.guest_name },
      { label: 'email.slackAlert.field.email', value: who?.email || doc.guest_email },
      { label: 'email.slackAlert.field.phone', value: who?.phone },
      { label: 'email.slackAlert.field.category', value: doc.category },
      { label: 'email.slackAlert.field.priority', value: doc.priority },
      { label: 'email.slackAlert.field.source', value: doc.source || 'APP' },
      { label: 'email.slackAlert.field.pod', value: doc.pod_title },
    ],
  });
}
