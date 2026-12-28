import mongoose, { Schema } from 'mongoose';
import { nextEntityNo } from '@modules/venues/entityIdCounter';
import { REDRESS_STATUSES, redressFields, type RedressRecord, type RedressStatus } from '@services/redress/redress.model';

/** Where a grievance is in its redressal: the shared desk's own statuses. */
export type GrievanceStatus = RedressStatus;
export const GRIEVANCE_STATUSES = REDRESS_STATUSES;

/** Which surface the grievance was raised from. EMAIL is a mailbox connected
 * under Mail Automation — the complainant wrote in rather than filling a form,
 * which is why `phone` below cannot be required. */
export type GrievanceSource = 'APP' | 'WEBSITE' | 'PORTAL' | 'EMAIL';
export const GRIEVANCE_SOURCES: GrievanceSource[] = ['APP', 'WEBSITE', 'PORTAL', 'EMAIL'];

/**
 * A grievance raised with DUNCIT: the app, mWeb, duncit.com or its mailbox. A
 * pet-store complaint never lands here — the store keeps its own queue
 * (commerce/storeLegal), with its own officer, numbers and staff.
 *
 * `grievance_no` is the permanent handle, GRV-000001. It is quoted back in
 * acknowledgements, escalations and, if it ever comes to it, in front of a
 * regulator. It is minted from a counter that only counts up, so a number is
 * never given to another grievance.
 */
export interface IGrievanceTicket extends RedressRecord {
  source: GrievanceSource;
  /** Optional — a grievance is answerable by email; a postal address is not required. */
  address: string;
  /**
   * The support ticket this grievance follows, when there is one — `ST-A1B2C3`,
   * `CB-…`, `CH-…` or `SOS-…`. Optional: a consumer may come straight to the
   * Grievance Officer, and a grievance is never refused for lack of a ticket.
   */
  support_ticket_ref: string;
}

const grievanceTicketSchema = new Schema<IGrievanceTicket>(
  {
    grievance_no: { type: String, default: null, unique: true, sparse: true, index: true },
    ...redressFields(),
    source: { type: String, enum: GRIEVANCE_SOURCES, default: 'APP', index: true },
    address: { type: String, default: '', trim: true, maxlength: 500 },
    support_ticket_ref: { type: String, default: '', trim: true, maxlength: 60, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// The queue view: open grievances, oldest first — the clock runs on the oldest.
grievanceTicketSchema.index({ status: 1, created_at: 1 });

// Minted on insert only, so the id never changes once anyone has seen it.
grievanceTicketSchema.pre('save', async function (next) {
  if (this.isNew && !this.grievance_no) {
    this.grievance_no = await nextEntityNo('GRV', 'grievance');
  }
  next();
});

export const GrievanceTicketModel =
  (mongoose.models.GrievanceTicket as mongoose.Model<IGrievanceTicket>) ||
  mongoose.model<IGrievanceTicket>('GrievanceTicket', grievanceTicketSchema);
