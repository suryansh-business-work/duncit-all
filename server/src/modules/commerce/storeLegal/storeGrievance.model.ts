import { Schema, model } from 'mongoose';
import { nextEntityNo } from '@modules/venues/entityIdCounter';
import { redressFields, type RedressRecord } from '@services/redress/redress.model';

/** What a store complaint is about: how the team sorts the queue. */
export const STORE_GRIEVANCE_CATEGORIES = [
  'DELIVERY',
  'DAMAGED_OR_WRONG',
  'QUALITY_OR_EXPIRY',
  'RETURN_OR_REFUND',
  'PRICE_OR_PAYMENT',
  'PRIVACY',
  'OTHER',
] as const;
export type StoreGrievanceCategory = (typeof STORE_GRIEVANCE_CATEGORIES)[number];

/**
 * A complaint or dispute raised with the PET STORE at ecomm.duncit.com. Its own
 * collection and its own numbers (SGR-000001): Duncit's Legal queue never sees
 * these, and the store's team never sees Duncit's grievances.
 */
export interface IStoreGrievance extends RedressRecord {
  category: StoreGrievanceCategory;
  /** The order it is about, as typed. A wrong number never blocks a complaint. */
  order_no: string;
}

const storeGrievanceSchema = new Schema<IStoreGrievance>(
  {
    grievance_no: { type: String, default: null, unique: true, sparse: true, index: true },
    ...redressFields(),
    category: { type: String, enum: STORE_GRIEVANCE_CATEGORIES, default: 'OTHER', index: true },
    order_no: { type: String, default: '', trim: true, maxlength: 60, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' }, collection: 'store_grievances' }
);

// The queue: open complaints, oldest first, because the clock runs on the oldest.
storeGrievanceSchema.index({ status: 1, created_at: 1 });

storeGrievanceSchema.pre('save', async function (next) {
  if (this.isNew && !this.grievance_no) this.grievance_no = await nextEntityNo('SGR', 'store_grievance');
  next();
});

export const StoreGrievanceModel = model<IStoreGrievance>('StoreGrievance', storeGrievanceSchema);
