import { Schema, model, Types, type Document } from 'mongoose';
import { ticketOrderItemSchema, type ITicketOrderItem } from './ticket.orderItem.model';

export type TicketStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED';
export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TicketCategory =
  | 'GENERAL'
  | 'PAYMENT'
  | 'BOOKING'
  | 'SAFETY'
  | 'TECHNICAL'
  | 'OTHER';
export type TicketAuthorRole = 'USER' | 'AGENT' | 'SYSTEM';

/**
 * Where the request came from.
 *
 * The main website can be written to by somebody with no account at all, so
 * an agent looking at a queue needs to know which of two very different
 * conversations they are in: one where they can open the account behind it,
 * and one where an email address is everything they have.
 *
 * EMAIL is a connected Gmail mailbox answering itself — see
 * `platform/mailAutomation`. It matters for the same reason WEBSITE does, plus
 * one more: the sender is holding an email thread, so a reply typed here has
 * to reach them there rather than only in an app they may not have.
 */
export type TicketSource = 'APP' | 'WEBSITE' | 'EMAIL' | 'STORE';
export const TICKET_SOURCES: TicketSource[] = ['APP', 'WEBSITE', 'EMAIL', 'STORE'];

export interface ITicketMessage {
  _id: Types.ObjectId;
  author_id: Types.ObjectId;
  author_role: TicketAuthorRole;
  body_html: string;
  body_text: string;
  attachments: string[];
  created_at: Date;
}

const messageSchema = new Schema<ITicketMessage>(
  {
    // The id, and only the id. The author's name and photo are resolved from
    // the account at read time; a website ticket has no account, so its
    // messages fall back to the ticket's `guest_name`.
    author_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    author_role: { type: String, enum: ['USER', 'AGENT', 'SYSTEM'], required: true },
    body_html: { type: String, default: '' },
    body_text: { type: String, default: '' },
    attachments: { type: [String], default: [] },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } }
);

export interface ITicket extends Document {
  /** Null only for a website message from somebody with no account. */
  user_id: Types.ObjectId | null;
  source: TicketSource;
  /** Who wrote in, when there is no account to read it from. */
  guest_name: string;
  guest_email: string;
  subject: string;
  category: TicketCategory;
  /** Optional pod this ticket is about (attached from "Contact Support" on a pod). */
  pod_id: Types.ObjectId | null;
  pod_title: string;
  /** The payment (Payment document id) this ticket is about — a failed-payment claim or a timed-out checkout. */
  payment_id: Types.ObjectId | null;
  /** The bought item this ticket is about — a pod-shop buyer reporting a problem with it. */
  order_item?: ITicketOrderItem | null;
  status: TicketStatus;
  priority: TicketPriority;
  assignee_id: Types.ObjectId | null;
  last_message_at: Date;
  /** When the ticket was moved to RESOLVED/CLOSED — drives the 3-day reopen window. */
  resolved_at: Date | null;
  /** Optional satisfaction feedback once the ticket is resolved/closed. */
  rating: number | null;
  feedback_comment: string;
  feedback_at: Date | null;
  /** When each side last opened the thread — drives the Sent/Seen ticks (B12). */
  user_last_read_at: Date | null;
  agent_last_read_at: Date | null;
  messages: Types.DocumentArray<ITicketMessage>;
  created_at: Date;
  updated_at: Date;
}

const ticketSchema = new Schema<ITicket>(
  {
    // Not required: a message from the website may have no account behind it.
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    source: { type: String, enum: TICKET_SOURCES, default: 'APP', index: true },
    guest_name: { type: String, default: '', trim: true, maxlength: 120 },
    guest_email: { type: String, default: '', trim: true, lowercase: true, maxlength: 160 },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    category: {
      type: String,
      enum: ['GENERAL', 'PAYMENT', 'BOOKING', 'SAFETY', 'TECHNICAL', 'OTHER'],
      default: 'GENERAL',
      index: true,
    },
    pod_id: { type: Schema.Types.ObjectId, ref: 'Pod', default: null, index: true },
    pod_title: { type: String, default: '', trim: true, maxlength: 200 },
    payment_id: { type: Schema.Types.ObjectId, ref: 'Payment', default: null },
    order_item: { type: ticketOrderItemSchema, default: null },
    status: {
      type: String,
      enum: ['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'],
      default: 'OPEN',
      index: true,
    },
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH'],
      default: 'MEDIUM',
    },
    assignee_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    last_message_at: { type: Date, default: Date.now, index: true },
    resolved_at: { type: Date, default: null },
    rating: { type: Number, default: null, min: 1, max: 5 },
    feedback_comment: { type: String, default: '', maxlength: 1000 },
    feedback_at: { type: Date, default: null },
    user_last_read_at: { type: Date, default: null },
    agent_last_read_at: { type: Date, default: null },
    messages: { type: [messageSchema], default: [] },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

ticketSchema.index({ status: 1, last_message_at: -1 });
// A failed-payment claim reuses the buyer's open ticket about the same payment.
// PARTIAL: only the few tickets that name a payment.
ticketSchema.index(
  { payment_id: 1, user_id: 1 },
  { partialFilterExpression: { payment_id: { $type: 'objectId' } } }
);

// The buyer's tickets on one order, and the E-commerce queue. PARTIAL: only
// tickets that name an order item.
ticketSchema.index(
  { 'order_item.order_id': 1, user_id: 1 },
  { partialFilterExpression: { 'order_item.order_id': { $type: 'objectId' } } }
);

export const TicketModel = model<ITicket>('Ticket', ticketSchema);
