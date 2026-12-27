import { ProductOrderModel } from '@modules/commerce/productOrder/productOrder.model';
import { ticketNo } from '@microservices/chat/support/unifiedTickets.service';
import { TicketModel, type ITicket } from '@modules/support/ticket/ticket.model';
import { StoreTicketModel, type StoreTicketAuthor } from './storeTicket.model';

const AUTHORS: Record<string, StoreTicketAuthor> = { USER: 'SHOPPER', AGENT: 'STAFF', SYSTEM: 'SYSTEM' };

/** The old queue kept the order number in front of the subject: `[ORD-9] Late order`. */
function splitSubject(subject: string) {
  const end = subject.indexOf('] ');
  if (!subject.startsWith('[') || end < 0) return { order_no: '', subject };
  return { order_no: subject.slice(1, end), subject: subject.slice(end + 2) };
}

async function toStoreTicket(old: ITicket) {
  const { order_no, subject } = splitSubject(old.subject);
  const order = order_no
    ? await ProductOrderModel.findOne({ channel: 'PET_STORE', order_no }).select('buyer_id').lean()
    : null;
  return {
    _id: old._id,
    // The number the shopper was given stays theirs.
    ticket_no: ticketNo('ST', String(old._id)),
    user_id: old.user_id,
    name: old.guest_name,
    email: old.guest_email,
    phone: '',
    subject,
    category: old.category,
    order_no,
    order_id: order?._id ?? null,
    order_verified: !!order?.buyer_id && String(order.buyer_id) === String(old.user_id),
    status: old.status,
    messages: old.messages.map((m) => {
      // The raiser's own replies were once saved as an agent's.
      const byRaiser = m.author_role === 'AGENT' && String(m.author_id) === String(old.user_id);
      const author = byRaiser ? 'SHOPPER' : AUTHORS[m.author_role];
      return {
        _id: m._id,
        author,
        staff_id: author === 'STAFF' ? m.author_id : null,
        body: [m.body_text, ...m.attachments].filter(Boolean).join('\n') || '—',
        created_at: m.created_at,
      };
    }),
    last_message_at: old.last_message_at,
    moved_from: old,
    created_at: old.created_at,
    updated_at: old.updated_at,
  };
}

/**
 * Moves pet-store tickets out of Duncit's support queue into the store's own.
 * Each keeps its id and number, and carries its old record whole. It leaves the
 * old queue only after it is in the new one, so a boot that stops half way
 * finishes on the next; an old server still running during a deploy may add one
 * more, which the next boot moves.
 */
export async function moveStoreTickets(): Promise<{ moved: number }> {
  const old = await TicketModel.find({ source: 'STORE' }).lean<ITicket[]>();
  for (const ticket of old) {
    const { _id, ...fields } = await toStoreTicket(ticket);
    await StoreTicketModel.updateOne({ _id }, { $setOnInsert: fields }, { upsert: true, timestamps: false });
    await TicketModel.deleteOne({ _id });
  }
  return { moved: old.length };
}
