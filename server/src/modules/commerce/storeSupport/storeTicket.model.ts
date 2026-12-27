import { Schema, model, type Document, type Types } from 'mongoose';
import { nextEntityNo } from '@modules/venues/entityIdCounter';

export const STORE_TICKET_STATUSES = ['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'] as const;
/** OPEN waits on the store's team, PENDING waits on the shopper. */
export type StoreTicketStatus = (typeof STORE_TICKET_STATUSES)[number];

export const STORE_TICKET_CATEGORIES = ['GENERAL', 'PAYMENT', 'BOOKING', 'SAFETY', 'TECHNICAL', 'OTHER'] as const;
/** The words an older storefront already sends. BOOKING is an order or a delivery. */
export type StoreTicketCategory = (typeof STORE_TICKET_CATEGORIES)[number];

export type StoreTicketAuthor = 'SHOPPER' | 'STAFF' | 'SYSTEM';

export interface IStoreTicketMessage {
  _id: Types.ObjectId;
  author: StoreTicketAuthor;
  /** Which of the store's team wrote it. Never shown to the shopper. */
  staff_id: Types.ObjectId | null;
  body: string;
  created_at: Date;
}

/**
 * A question or problem a PET STORE shopper raised at ecomm.duncit.com. Its own
 * collection, numbers (SST-000001) and staff: it is answered in the ecomm
 * portal, and Duncit's Support console never sees it.
 */
export interface IStoreTicket extends Document {
  ticket_no: string;
  /** The shopper's account; null for a guest, who is reached by email. */
  user_id: Types.ObjectId | null;
  name: string;
  email: string;
  phone: string;
  subject: string;
  category: StoreTicketCategory;
  /** As the shopper gave it, which may match no order. */
  order_no: string;
  order_id: Types.ObjectId | null;
  /** True when the shopper proved the order is theirs. Only then does the order page show the ticket. */
  order_verified: boolean;
  status: StoreTicketStatus;
  messages: Types.DocumentArray<IStoreTicketMessage>;
  last_message_at: Date;
  /** The untouched Support console record this one was moved from. Kept for a rollback. */
  moved_from?: unknown;
  created_at: Date;
  updated_at: Date;
}

const messageSchema = new Schema<IStoreTicketMessage>({
  author: { type: String, enum: ['SHOPPER', 'STAFF', 'SYSTEM'], required: true },
  staff_id: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  body: { type: String, required: true },
  created_at: { type: Date, default: () => new Date() },
});

const storeTicketSchema = new Schema<IStoreTicket>(
  {
    ticket_no: { type: String, unique: true, sparse: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    name: { type: String, default: '', trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, default: '', trim: true, maxlength: 24 },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    category: { type: String, enum: STORE_TICKET_CATEGORIES, default: 'GENERAL' },
    order_no: { type: String, default: '', trim: true, maxlength: 40 },
    order_id: { type: Schema.Types.ObjectId, ref: 'ProductOrder', default: null, index: true },
    order_verified: { type: Boolean, default: false },
    status: { type: String, enum: STORE_TICKET_STATUSES, default: 'OPEN' },
    messages: { type: [messageSchema], default: [] },
    last_message_at: { type: Date, default: () => new Date() },
    moved_from: { type: Schema.Types.Mixed, select: false },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'store_support_tickets' }
);

storeTicketSchema.index({ last_message_at: -1 });
storeTicketSchema.index({ status: 1, last_message_at: -1 });

storeTicketSchema.pre('save', async function (next) {
  if (!this.ticket_no) this.ticket_no = await nextEntityNo('SST', 'store_ticket');
  next();
});

export const StoreTicketModel = model<IStoreTicket>('StoreTicket', storeTicketSchema);
