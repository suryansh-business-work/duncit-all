import { Types } from 'mongoose';
import { HostModel } from '@modules/venues/host/host.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { ClubAdminProfileModel } from '@modules/clubs/clubAdminProfile/clubAdminProfile.model';
import { verifiedAccountsFor } from '../../payout.accounts';

const imps = { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '' };

describe('verifiedAccountsFor — approved records only', () => {
  it('answers nothing for an id that is not an ObjectId', async () => {
    expect(await verifiedAccountsFor('nope')).toEqual([]);
  });

  it('lists the account of every approved record the person owns, each tagged with where it came from', async () => {
    const user = new Types.ObjectId();
    await HostModel.collection.insertOne({ _id: new Types.ObjectId(), user_id: user, status: 'APPROVED', full_name: 'Host', bank_account: imps } as never);
    await VenueModel.collection.insertOne({ _id: new Types.ObjectId(), owner_user_id: user, status: 'APPROVED', venue_name: 'Venue', bank_account: imps } as never);
    await EcommBrandModel.collection.insertOne({
      _id: new Types.ObjectId(),
      owner_user_id: user,
      status: 'APPROVED',
      brand_name: 'Brand',
      account_holder_name: 'Asha Rao',
      upi_id: 'asha@okhdfc',
    } as never);
    await ClubAdminProfileModel.collection.insertOne({ _id: new Types.ObjectId(), user_id: user, status: 'APPROVED', full_name: 'Club', bank_account: imps } as never);

    const accounts = await verifiedAccountsFor(String(user));
    expect(accounts.map((a) => [a.source, a.label, a.payout_method])).toEqual([
      ['HOST', 'Host', 'IMPS'],
      ['VENUE', 'Venue', 'IMPS'],
      ['ECOMM_BRAND', 'Brand', 'UPI'],
      ['CLUB_ADMIN', 'Club', 'IMPS'],
    ]);
  });

  it('does not trust a club admin who is not approved, or one with no account saved', async () => {
    const user = new Types.ObjectId();
    await ClubAdminProfileModel.collection.insertOne({ _id: new Types.ObjectId(), user_id: user, status: 'DRAFT', full_name: 'Draft', bank_account: imps } as never);
    const bare = new Types.ObjectId();
    await ClubAdminProfileModel.collection.insertOne({ _id: new Types.ObjectId(), user_id: bare, status: 'APPROVED' } as never);
    expect(await verifiedAccountsFor(String(user))).toEqual([]);
    expect(await verifiedAccountsFor(String(bare))).toEqual([]);
  });

  it('labels every kind of nameless approved record with an empty string', async () => {
    const user = new Types.ObjectId();
    await HostModel.collection.insertOne({ _id: new Types.ObjectId(), user_id: user, status: 'APPROVED', bank_account: imps } as never);
    await VenueModel.collection.insertOne({ _id: new Types.ObjectId(), owner_user_id: user, status: 'APPROVED', bank_account: imps } as never);
    await EcommBrandModel.collection.insertOne({ _id: new Types.ObjectId(), owner_user_id: user, status: 'APPROVED', upi_id: 'asha@okhdfc' } as never);
    expect((await verifiedAccountsFor(String(user))).map((a) => [a.source, a.label])).toEqual([
      ['HOST', ''],
      ['VENUE', ''],
      ['ECOMM_BRAND', ''],
    ]);
  });

  it('labels a nameless approved record with an empty string', async () => {
    const user = new Types.ObjectId();
    await ClubAdminProfileModel.collection.insertOne({ _id: new Types.ObjectId(), user_id: user, status: 'APPROVED', bank_account: imps } as never);
    expect((await verifiedAccountsFor(String(user)))[0]).toMatchObject({ source: 'CLUB_ADMIN', label: '' });
  });
});
