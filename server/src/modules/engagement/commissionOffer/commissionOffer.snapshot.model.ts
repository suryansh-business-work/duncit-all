/** The embedded shapes a commission offer leaves behind: on the pod it was
 * claimed for, and on the payout releases that pod settled with. */
import { Schema } from 'mongoose';
import { BENEFICIARY_KINDS, COMMISSION_COMPONENTS, type CommissionWaived, type PodCommissionOffer } from './commissionOffer.rules';

export const podCommissionOfferSchema = new Schema<PodCommissionOffer>(
  {
    offer_id: { type: Schema.Types.ObjectId, ref: 'CommissionOffer', required: true },
    member_id: { type: Schema.Types.ObjectId, ref: 'CommissionOfferMember', required: true },
    kind: { type: String, enum: BENEFICIARY_KINDS, required: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    venue_id: { type: Schema.Types.ObjectId, ref: 'Venue', default: null },
    name: { type: String, default: '' },
    discount_pct: { type: Number, required: true, min: 1, max: 100 },
    components: { type: [{ type: String, enum: COMMISSION_COMPONENTS }], default: [] },
  },
  { _id: false }
);

const rupees = { type: Number, default: 0 } as const;

export const commissionWaivedSchema = new Schema<CommissionWaived>(
  {
    platform_fee: rupees,
    host_commission: rupees,
    venue_commission: rupees,
    club_admin: rupees,
    duncit_total: rupees,
  },
  { _id: false }
);
