import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { LegalInfoModel } from '@modules/content/legalInfo/legalInfo.model';
import { FinanceSettingsModel, getFinanceSettings } from '@modules/finance/finance/finance.model';
import { invoiceDataForPayment } from '@modules/finance/payment/payment.invoice';
import type { IPayment } from '@modules/finance/payment/payment.model';
import { grievanceService } from '@modules/content/grievance/grievance.service';
import { PodModel } from '@modules/pods/pod/pod.model';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { InventoryProductModel } from '@modules/venues/inventory/inventory.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { bookingTermsResolvers } from '../../bookingTerms.resolver';

const ask = (args: { pod_id?: string | null; product_ids?: string[] | null }) =>
  bookingTermsResolvers.Query.bookingTerms(null, args);

const host = () => UserModel.create({ auth: { email: 'asha@example.test' }, profile: { first_name: 'Asha', last_name: 'Rao' } });
const venue = async () => {
  const _id = new Types.ObjectId();
  await VenueModel.collection.insertOne({
    _id, venue_name: 'Dek Cafe', address_line1: '1 Mall Road', city: 'Lucknow', state: 'UP',
  } as never);
  return _id;
};
const pod = async (over: Record<string, unknown> = {}) => {
  const _id = new Types.ObjectId();
  await PodModel.collection.insertOne({ _id, pod_title: 'Games', pod_hosts_id: [], deleted_at: null, ...over } as never);
  return String(_id);
};
const product = async (brandId: Types.ObjectId | null) => {
  const _id = new Types.ObjectId();
  await InventoryProductModel.collection.insertOne({ _id, sku: String(_id), brand_id: brandId } as never);
  return String(_id);
};
const brand = (over: Record<string, unknown>) =>
  EcommBrandModel.create({
    owner_user_id: new Types.ObjectId(), address_line1: '9 Home Lane', city: 'Pune', state: 'MH', postal_code: '411001', ...over,
  });

describe('bookingTerms', () => {
  it('names the host, the venue, the company and the refund rules of a pod', async () => {
    const asha = await host();
    const cutoff = new Date('2027-01-02T10:00:00.000Z');
    const id = await pod({
      pod_hosts_id: [asha._id], venue_id: await venue(), min_paid_guests: 6, venue_agreement: { booking_cutoff_at: cutoff },
    });
    await LegalInfoModel.create({ key: 'default', legal_name: 'Duncit Co', registered_address: '2 Office Road' });
    await getFinanceSettings();
    await FinanceSettingsModel.updateMany({}, { $set: { default_backout_deduction_pct: 15, refund_processing_days: 5 } });

    expect(await ask({ pod_id: id })).toMatchObject({
      host_names: ['Asha Rao'],
      venue_name: 'Dek Cafe',
      venue_address: expect.stringContaining('1 Mall Road'),
      booked_through: 'Duncit Co',
      booked_through_address: '2 Office Road',
      refund_days: 5,
      backout_deduction_pct: 15,
      min_paid_guests: 6,
      min_guests_checked_at: cutoff.toISOString(),
      suppliers: [],
    });
  });

  it('gives away no address for a pod at a private place, and no time nobody agreed', async () => {
    const id = await pod({ zone_name: 'Gomti Nagar', min_paid_guests: 4, pod_hosts_id: [new Types.ObjectId()] });
    expect(await ask({ pod_id: id })).toMatchObject({
      host_names: [], venue_name: '', venue_address: '', min_paid_guests: 4, min_guests_checked_at: null,
    });
  });

  it('says nothing is kept, and no minimum, when neither was ever set', async () => {
    await getFinanceSettings();
    await FinanceSettingsModel.collection.updateMany({}, { $set: { default_backout_deduction_pct: null } });
    const id = await pod({ pod_hosts_id: null });
    expect(await ask({ pod_id: id })).toMatchObject({ host_names: [], min_paid_guests: 0, backout_deduction_pct: 0 });
  });

  it('falls back to the business name until Legal publishes the company', async () => {
    const settings = await getFinanceSettings();
    const terms = await ask({});
    expect(terms.booked_through).toBe(settings.business_name);
    expect(terms.min_paid_guests).toBe(0);
  });

  it.each([['is_hidden'], ['hidden_by_club']])('says nothing about a pod that is %s', async (flag) => {
    const id = await pod({ [flag]: true, venue_id: await venue(), min_paid_guests: 3 });
    expect(await ask({ pod_id: id })).toMatchObject({ venue_name: '', min_paid_guests: 0 });
  });

  it('answers an unknown or malformed pod with the general terms', async () => {
    for (const id of ['nope', String(new Types.ObjectId())]) {
      expect(await ask({ pod_id: id })).toMatchObject({ host_names: [], refund_days: expect.any(Number) });
    }
  });

  it('names each brand once, and the street only when a GSTIN already makes it public', async () => {
    const registered = await brand({ brand_name: 'Mugs', registered_business_name: 'Mugs LLP', gstin: '27AAAAA0000A1Z5' });
    const small = await brand({ brand_name: 'Tees' });
    const ids = [await product(registered._id), await product(registered._id), await product(small._id), await product(null), 'bad'];
    const { suppliers } = await ask({ product_ids: ids });
    expect(suppliers).toEqual([
      {
        brand_id: String(registered._id), brand_name: 'Mugs', legal_name: 'Mugs LLP', gstin: '27AAAAA0000A1Z5',
        address: '9 Home Lane, Pune, MH, 411001, India',
      },
      { brand_id: String(small._id), brand_name: 'Tees', legal_name: '', gstin: '', address: 'Pune, MH' },
    ]);
  });

  it("adds nobody for Duncit's own stock", async () => {
    expect((await ask({ product_ids: [await product(null)] })).suppliers).toEqual([]);
  });
});

describe('foodSellerTerms', () => {
  const sell = (venue_id: string) => bookingTermsResolvers.Query.foodSellerTerms(null, { venue_id });
  const foodVenue = async (over: Record<string, unknown> = {}) => {
    const _id = new Types.ObjectId();
    await VenueModel.collection.insertOne({
      _id,
      venue_name: 'Dek Cafe',
      status: 'APPROVED',
      is_active: true,
      offers_food: true,
      gstin: '09AAAAA0000A1Z5',
      food_licences: { fssai_number: '12345678901234' },
      address_line1: '1 Mall Road',
      city: 'Lucknow',
      state: 'UP',
      postal_code: '226001',
      ...over,
    } as never);
    return String(_id);
  };

  it('names the venue as its invoice prints it, and the company the order goes through', async () => {
    await LegalInfoModel.create({
      key: 'default', legal_name: 'Duncit Co', registered_address: '2 Office Road', support_email: 'help@example.test',
    });
    expect(await sell(await foodVenue())).toMatchObject({
      venue_name: 'Dek Cafe',
      venue_address: '1 Mall Road, Lucknow, UP, 226001',
      venue_gstin: '09AAAAA0000A1Z5',
      venue_fssai: '12345678901234',
      booked_through: 'Duncit Co',
      booked_through_address: '2 Office Road',
      support_email: 'help@example.test',
    });
  });

  it('leaves blank what a venue has not given', async () => {
    const id = await foodVenue({ venue_name: null, gstin: null, food_licences: null });
    expect(await sell(id)).toMatchObject({
      venue_name: '', venue_address: '1 Mall Road, Lucknow, UP, 226001', venue_gstin: '', venue_fssai: '',
    });
  });

  it.each([
    ['not approved', { status: 'PENDING' }],
    ['switched off', { is_active: false }],
    ['selling no food', { offers_food: false }],
  ])('gives away nothing about a venue that is %s', async (_label, over) => {
    const terms = await sell(await foodVenue(over));
    expect(terms).toMatchObject({ venue_name: '', venue_address: '', venue_gstin: '', venue_fssai: '' });
    expect(terms.booked_through).not.toBe('');
  });

  it('answers a malformed venue id with the company alone', async () => {
    expect(await sell('nope')).toMatchObject({ venue_name: '', venue_gstin: '' });
  });
});

describe('the invoice of a payment that kept its terms', () => {
  const payment = (metadata: Record<string, unknown>) =>
    ({ metadata, user_name: 'Riya', user_email: 'r@example.test', subtotal: 500, gst_pct: 0, gst_amount: 0, total: 500, description: 'Pod' }) as unknown as IPayment;

  it('names the hosts and each brand as they stood at checkout', async () => {
    const data = await invoiceDataForPayment(
      payment({
        booking_terms: {
          host_names: ['Asha', 'Ravi'],
          suppliers: [
            { brand_name: 'Mugs', legal_name: 'Mugs LLP', address: 'Pune', gstin: 'G1' },
            { brand_name: 'Tees', legal_name: '', address: '', gstin: '' },
          ],
        },
      }),
      { paymentMethod: 'Razorpay' }
    );
    expect(data.suppliers).toEqual([
      { label: 'Hosted by', name: 'Asha, Ravi', detail: '' },
      { label: 'Products supplied by', name: 'Mugs LLP', detail: 'Pune · GSTIN: G1' },
      { label: 'Products supplied by', name: 'Tees', detail: '' },
    ]);
    expect(data.grievance_contact).toBe('');
  });

  it('names nobody on an older payment, and prints the officer once Legal names one', async () => {
    const officer = jest.spyOn(grievanceService, 'officer');
    officer.mockResolvedValueOnce({ name: 'Officer A', email: 'o@example.test', phone: '' } as never);
    const named = await invoiceDataForPayment(payment({}), { paymentMethod: 'Razorpay' });
    expect(named.suppliers).toEqual([]);
    expect(named.grievance_contact).toBe('Officer A, o@example.test');

    officer.mockRejectedValueOnce(new Error('down'));
    const without = await invoiceDataForPayment({ ...payment({}), metadata: undefined } as never, { paymentMethod: 'Razorpay' });
    expect(without.grievance_contact).toBe('');
    officer.mockRestore();
  });
});
