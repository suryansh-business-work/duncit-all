import { invoiceTicketParts } from '../../payment.invoice';
import type { IPayment } from '../../payment.model';

/** The invoice takes a pod's ticket price apart exactly as the checkout did. */
const pay = (over: Record<string, unknown> = {}) =>
  ({ target_type: 'POD', platform_fee_pct: 5, gst_pct: 18, total: 1180, round_off: 0, metadata: {}, ...over }) as unknown as IPayment;

describe('invoiceTicketParts', () => {
  it('splits the ticket into pod price, platform fee and GST that add up to it', () => {
    expect(invoiceTicketParts(pay())).toEqual({ total: 1180, pod_price: 950, platform_fee_pct: 5, platform_fee: 50, gst: 180 });
  });

  it('takes the fee off the whole price when no GST was charged', () => {
    expect(invoiceTicketParts(pay({ gst_pct: undefined, total: 500 }))).toMatchObject({ pod_price: 475, platform_fee: 25, gst: 0 });
  });

  it('leaves out the round-off, and rented items with their deposits', () => {
    const parts = invoiceTicketParts(pay({ total: 801, round_off: 0.5, gst_pct: 0, metadata: { rental_total: 300 } }));
    expect(parts).toMatchObject({ total: 500.5, platform_fee: 25.03, pod_price: 475.47 });
  });

  it('has nothing to say without a platform fee, off a pod, or when coins paid for everything', () => {
    expect(invoiceTicketParts(pay({ platform_fee_pct: undefined }))).toBeUndefined();
    expect(invoiceTicketParts(pay({ target_type: 'PRODUCT' }))).toBeUndefined();
    expect(invoiceTicketParts(pay({ total: 0 }))).toBeUndefined();
  });
});
