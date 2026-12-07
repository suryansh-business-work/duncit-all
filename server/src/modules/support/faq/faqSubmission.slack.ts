import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';
import { ticketNo } from '@microservices/chat/support/unifiedTickets.service';

/**
 * Announce a question someone asked from the FAQ page. It has no number of its
 * own, so it gets one the same way the other queues do (FAQ-<id tail>), and the
 * link opens the submissions list — there is no single-question page.
 */
export function announceFaqSubmission(doc: {
  _id: unknown;
  question: string;
  email?: string | null;
  super_category_slug?: string | null;
}): void {
  const id = String(doc._id);
  queueSlackAlert({
    event: 'SUPPORT_FAQ_SUBMISSION',
    entityId: id,
    reference: ticketNo('FAQ', id),
    path: '/faqs/submissions',
    summary: doc.question,
    fields: [
      { label: 'email.slackAlert.field.email', value: doc.email },
      { label: 'email.slackAlert.field.category', value: doc.super_category_slug },
    ],
  });
}
