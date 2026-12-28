import { getUrlConfigs } from '@config/url-configs';
import { logs } from '@observability/log';
import { orderUrlFor } from '@modules/commerce/store/store.emails';
import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { sendEmail } from '@services/email/email.service';
import { trimTrailingSlash } from '@utils/url';
import type { IStoreTicket } from './storeTicket.model';

/** Where the shopper reads the thread: the order it is about, their account, or the Contact page. */
async function threadUrl(ticket: IStoreTicket): Promise<string> {
  const order = ticket.order_verified ? await ProductOrderModel.findById(ticket.order_id) : null;
  if (order) return orderUrlFor(order);
  const base = trimTrailingSlash((await getUrlConfigs()).ecommUrl);
  return `${base}${ticket.user_id ? '/account/support' : '/contact'}`;
}

const SUBJECTS = {
  'store-ticket-received': 'We have your message',
  'store-ticket-reply': 'A reply to your message',
  'store-ticket-resolved': 'Your request is resolved',
} as const;

/** Write to the shopper. Never throws: the ticket is already saved and a mailbox outage must not undo it. */
export async function mailShopper(template: keyof typeof SUBJECTS, ticket: IStoreTicket, message: string): Promise<void> {
  try {
    await sendEmail({
      to: ticket.email,
      subject: `${SUBJECTS[template]} — ${ticket.ticket_no}`,
      template,
      category: 'support',
      vars: {
        name: ticket.name.split(/\s+/)[0],
        ticket_no: ticket.ticket_no,
        order_no: ticket.order_no || '—',
        subject: ticket.subject,
        message,
        ticket_url: await threadUrl(ticket),
      },
    });
  } catch (error) {
    logs.server.warn('store-support', template, { error, ticket_no: ticket.ticket_no });
  }
}
