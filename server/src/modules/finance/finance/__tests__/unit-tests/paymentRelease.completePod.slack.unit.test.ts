/**
 * paymentReleaseService.completePod → Finance Slack alert. What matters: once a
 * completion's releases are saved, Finance is told about exactly that batch (the
 * same release rows, with their shared batch id), and the beneficiary emails
 * still go out; a completion refused by a guard announces nothing.
 */
const announcePaymentReleases = jest.fn();
const releaseCreate = jest.fn();
const releaseFindOne = jest.fn();
const sendEmail = jest.fn();
const computePodSettlement = jest.fn();

jest.mock('../../finance.slack', () => ({
  announcePaymentReleases: (r: unknown) => announcePaymentReleases(r),
}));
jest.mock('../../paymentRelease.model', () => ({
  PaymentReleaseModel: {
    findOne: (...a: unknown[]) => releaseFindOne(...a),
    // An ECOMM release already exists, so the seller step adds none.
    exists: async () => true,
    insertMany: (rows: unknown[]) => Promise.all(rows.map((row) => releaseCreate(row))),
  },
}));
// The model mocks above and below need no database, so neither does the transaction around them.
jest.mock('@utils/mongoTransaction', () => ({ ...jest.requireActual('@utils/mongoTransaction'), withTransaction: (work: (session: undefined) => unknown) => work(undefined) }));
jest.mock('@modules/pods/pod/pod.model', () => ({
  isFreePod: () => false,
  PodModel: { findById: async () => pod, updateOne: async () => ({ modifiedCount: 0 }) },
}));
jest.mock('@modules/pods/pod/pod.lifecycle', () => ({ POD_COMPLETE_LEAD_MINUTES: 30, podCompletionOpen: () => true }));
jest.mock('@modules/venues/venue/venue.model', () => ({ VenueModel: {} }));
jest.mock('@modules/access/user/user.model', () => ({
  UserModel: { findById: async () => ({ _id: 'host1', email: 'hari@x.com', first_name: 'Hari', last_name: 'P' }) },
}));
jest.mock('@services/email/email.service', () => ({ sendEmail: (a: unknown) => sendEmail(a) }));
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({ whatsappService: {} }));
jest.mock('../../finance.model', () => ({
  getFinanceSettings: async () => ({ currency_symbol: '₹' }),
  partyTemplateOf: jest.fn(),
}));
jest.mock('../../settlement.service', () => ({
  venueUsageOf: () => null,
  computePodSettlement: (...a: unknown[]) => computePodSettlement(...a),
  SETTLEMENT_ENGINE_VERSION: 2,
}));
jest.mock('@services/payout/payout.pdf', () => ({ generatePayoutPdf: jest.fn() }));
jest.mock('@utils/table-query', () => ({ runTableQuery: jest.fn() }));
jest.mock('@modules/engagement/commissionOffer/commissionOffer.usage', () => ({
  releaseOffersQuietly: jest.fn(),
  settleOffersOfPod: async () => undefined,
}));
jest.mock('@modules/engagement/leaderboard/leaderboard.service', () => ({
  leaderboardService: { awardForCompletedPod: async () => undefined },
}));

import { paymentReleaseService } from '../../paymentRelease.service';

const pod = { _id: 'pod1', pod_title: 'Pottery Night', pod_hosts_id: ['host1'], venue_id: null, venue_slot_id: null, club_id: null, pod_party_media: [] };
const ADMIN = { id: '64b7f0c2a1b2c3d4e5f6a7b8', isAdmin: true };

const settlement = {
  has_venue: false,
  venue_slot_linked: false,
  complete_expired: false,
  booked_seats: 4,
  attended_seats: 4,
  host_payout_amount: 1200,
  host: {},
  venue: null,
  commission_offers: [],
  commission_waived: 0,
  attended_total: 2000,
  waterfall: { pool_amount: 1500, host_amount: 1200, club_admin_amount: 0, venue_receives: 0 },
};

beforeEach(() => {
  jest.clearAllMocks();
  releaseFindOne.mockResolvedValue(null);
  computePodSettlement.mockResolvedValue(settlement);
  releaseCreate.mockImplementation(async (fields: Record<string, unknown>) => ({
    _id: 'rel-doc-1',
    status: 'PENDING',
    created_at: new Date('2026-12-07T10:00:00.000Z'),
    updated_at: new Date('2026-12-07T10:00:00.000Z'),
    ...fields,
  }));
  sendEmail.mockResolvedValue(undefined);
});

describe('paymentReleaseService.completePod Slack alert', () => {
  it('announces the saved batch of releases to Finance and still emails the beneficiary', async () => {
    const out = await paymentReleaseService.completePod({ pod_id: 'pod1' }, ADMIN);
    expect(announcePaymentReleases).toHaveBeenCalledTimes(1);
    const releases = announcePaymentReleases.mock.calls[0][0];
    expect(releases).toHaveLength(1);
    expect(releases[0]).toEqual(
      expect.objectContaining({ kind: 'HOST_PAYMENT', pod_title: 'Pottery Night', beneficiary_name: 'Hari P', amount_requested: 1200 })
    );
    expect(String(releases[0].batch_id)).toMatch(/^set_/);
    expect(out.releases[0].release_id).toBe(releases[0].release_id);
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'hari@x.com', template: 'payout-submitted' }));
  });

  it('announces nothing when the pod was already submitted', async () => {
    releaseFindOne.mockResolvedValue({ _id: 'existing' });
    await expect(paymentReleaseService.completePod({ pod_id: 'pod1' }, ADMIN)).rejects.toThrow('already been submitted');
    expect(releaseCreate).not.toHaveBeenCalled();
    expect(announcePaymentReleases).not.toHaveBeenCalled();
  });
});
