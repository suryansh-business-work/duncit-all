import { Types } from 'mongoose';

jest.mock('@modules/venues/venue/venue.model', () => ({ VenueModel: { findById: jest.fn() } }));
jest.mock('@modules/pods/pod/pod.products', () => ({ resolveClubCategory: jest.fn() }));
jest.mock('../../rentalSettings.service', () => ({ rentalSettingsService: { get: jest.fn() } }));
jest.mock('../../rentalStock.model', () => ({ RentalStockModel: { find: jest.fn() } }));
jest.mock('@modules/commerce/store/store.shared', () => ({ idText: (value: unknown) => String(value) }));

import { VenueModel } from '@modules/venues/venue/venue.model';
import { rentalSettingsService } from '../../rentalSettings.service';
import { resolveRentalLines } from '../../rentalCheckout';

/*
  Renting after the cut-off is refused at checkout, in words that hold for every
  cut-off Finance can set: 0 hours means "until the pod starts", never "closed 0
  hours before it starts".
*/

const HOUR_MS = 3_600_000;
const settings = rentalSettingsService.get as unknown as jest.Mock;
const ITEM = new Types.ObjectId().toHexString();

const rent = (startsInMs: number) =>
  resolveRentalLines(
    { _id: new Types.ObjectId(), venue_id: new Types.ObjectId(), pod_mode: 'PHYSICAL', pod_date_time: new Date(Date.now() + startsInMs) },
    [{ item_id: ITEM, quantity: 1 }],
    1
  );

beforeEach(() => jest.clearAllMocks());

describe('resolveRentalLines, after the cut-off', () => {
  it('a cut-off of 0 hours says renting closes when the pod starts', async () => {
    settings.mockResolvedValue({ enabled: true, booking_cutoff_hours: 0 });
    await expect(rent(-HOUR_MS)).rejects.toMatchObject({
      message: 'Renting closes when the pod starts',
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(VenueModel.findById).not.toHaveBeenCalled();
  });

  it('a cut-off of some hours says how many', async () => {
    settings.mockResolvedValue({ enabled: true, booking_cutoff_hours: 2 });
    await expect(rent(HOUR_MS)).rejects.toThrow('Renting for this pod closed 2 hours before it starts');
    expect(VenueModel.findById).not.toHaveBeenCalled();
  });
});
