import { Schema } from 'mongoose';

/**
 * Duncit's commission tax invoice to a seller (CGST Rules, rule 46), frozen on
 * the payout release when it was approved. The PDF prints these values only, so
 * a later change of rate, address or commission never rewrites an issued invoice.
 */
export interface ICommissionInvoiceParty {
  name: string;
  address: string;
  /** Empty for a seller with no GSTIN. */
  gstin: string;
}

export interface ICommissionInvoice {
  invoice_no: string;
  issued_at: Date;
  supplier: ICommissionInvoiceParty;
  recipient: ICommissionInvoiceParty;
  sac: string;
  gst_pct: number;
  /** GST state code of the recipient; the supplier's own when it is not known. */
  place_of_supply: string;
  /** The commission and its GST: the recorded commission when the GST is inside it, more when charged on top. */
  total_amount: number;
  taxable_amount: number;
  gst_amount: number;
  /** GST taken from the payout on top of the commission; 0 when it was inside the commission. */
  gst_on_top_amount: number;
}

const text = { type: String, default: '' };
const money = { type: Number, required: true, min: 0 };

const partySchema = new Schema<ICommissionInvoiceParty>({ name: text, address: text, gstin: text }, { _id: false });

export const commissionInvoiceSchema = new Schema<ICommissionInvoice>(
  {
    invoice_no: { type: String, required: true },
    issued_at: { type: Date, required: true },
    supplier: { type: partySchema, required: true },
    recipient: { type: partySchema, required: true },
    sac: { type: String, required: true },
    gst_pct: money,
    place_of_supply: text,
    total_amount: money,
    taxable_amount: money,
    gst_amount: money,
    gst_on_top_amount: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);
