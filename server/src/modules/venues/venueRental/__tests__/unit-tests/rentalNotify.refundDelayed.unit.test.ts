/**
 * notifyRentalRefundDelayed → Finance alert. What matters: the Finance desk
 * alert carries the refused refund (booking id, payment reference, the Rented
 * Items page, the amount due, the gateway's reason and the item) so it can go to
 * Finance's picked Slack channel as a linked post; the guest is still told.
 */
const alertStaff = jest.fn();
const notifyEvent = jest.fn();

jest.mock('@services/notify/staffAlert', () => ({ alertStaff: (a: unknown) => alertStaff(a) }));
jest.mock('@services/notify/notify.service', () => ({ notifyEvent: (a: unknown) => notifyEvent(a) }));
jest.mock('@services/notify/notify.recipients', () => ({
  loadNotifyRecipients: async () => new Map([['user1', { _id: 'user1' }]]),
  recipientName: () => 'Asha',
}));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: async () => ({ mwebUrl: 'https://m.example/', partnersUrl: 'https://p.example' }) }));
jest.mock('@modules/pods/pod/pod.model', () => ({
  PodModel: { findById: () => ({ setOptions: () => ({ select: () => ({ lean: async () => ({ pod_title: 'Board Games', pod_date_time: null }) }) }) }) },
}));
jest.mock('@modules/venues/venue/venue.model', () => ({
  VenueModel: { findById: () => ({ select: () => ({ lean: async () => null }) }) },
}));
jest.mock('@modules/finance/finance/finance.model', () => ({
  getFinanceSettings: async () => ({ currency_symbol: '₹' }),
  refundProcessingDaysOf: () => 7,
}));
jest.mock('../../rentalBooking.model', () => ({
  RentalBookingModel: { updateMany: async () => ({}) },
  rentalEventPush: (e: unknown) => e,
}));

import { notifyRentalRefundDelayed } from '../../rentalNotify';

const booking = {
  _id: 'bk1',
  payment_doc_id: 'pdoc1',
  payment_ref: 'PAY-77',
  pod_id: 'pod1',
  venue_id: 'v1',
  user_id: 'user1',
  name: 'UNO Cards',
  quantity: 2,
  rent_amount: 100,
  deposit_amount: 200,
  refund_due: 250,
  status: 'RETURNED',
  damage_claim: 0,
} as never;

beforeEach(() => {
  jest.clearAllMocks();
  notifyEvent.mockResolvedValue(null);
  alertStaff.mockResolvedValue(undefined);
});

it('passes the refused refund to the Finance alert and still tells the guest', async () => {
  await notifyRentalRefundDelayed(booking, 'Razorpay retries used up');
  expect(notifyEvent).toHaveBeenCalledWith(expect.objectContaining({ event: 'USER_RENTAL_REFUND_DELAYED' }));
  expect(alertStaff).toHaveBeenCalledWith(
    expect.objectContaining({
      desk: 'FINANCE',
      title: 'Rental refund needs review — PAY-77',
      refusedRefund: {
        entityId: 'bk1',
        reference: 'PAY-77',
        path: '/rented-items',
        amount: 250,
        reason: 'Razorpay retries used up',
        name: 'UNO Cards × 2',
      },
    })
  );
});
