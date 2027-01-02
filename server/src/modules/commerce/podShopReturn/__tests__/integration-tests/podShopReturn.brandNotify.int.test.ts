jest.mock('@observability/log', () => ({ logs: { server: { warn: jest.fn(), error: jest.fn(), info: jest.fn() } } }));
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn().mockResolvedValue({ partnersUrl: 'https://partners.duncit.test/' }) }));

import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { sendEmail } from '@services/email/email.service';
import { UserModel } from '@modules/access/user/user.model';
import { EmailClaimModel } from '@modules/content/emailLog/emailClaim.model';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { EcommBrandModel } from '@modules/venues/ecommBrand/ecommBrand.model';
import { notifyBrandOfReturnRequest } from '../../podShopReturn.brandNotify';
import { PodShopReturnModel } from '../../podShopReturn.model';

/** What a brand hears when a buyer asks to send its goods back: once, in the app and by email. */

const mockSend = sendEmail as jest.Mock;
const mockWarn = logs.server.warn as jest.Mock;
let seq = 0;

const spyInApp = () => jest.spyOn(notificationService, 'create');

async function seedReturn(auth: { email?: string } = { email: `brand-return${++seq}@x.com` }) {
  seq += 1;
  const owner = await UserModel.create({ auth, profile: { first_name: 'Kavya' } });
  const brand = await EcommBrandModel.create({ owner_user_id: owner._id, brand_name: `Brand ${seq}` });
  const ret = await PodShopReturnModel.create({
    return_no: `RET-B${seq}`,
    order_id: new Types.ObjectId(),
    order_no: `ord_brand_${seq}`,
    payment_id: new Types.ObjectId(),
    brand_ids: [brand._id],
    items: [{ product_id: new Types.ObjectId(), name: 'Leash', qty: 2, unit_cost: 100 }],
    reason: 'Too small',
    gross: 200,
  });
  return { owner, brand, ret };
}

beforeAll(async () => {
  await EmailClaimModel.init();
});

beforeEach(() => {
  mockSend.mockClear();
  mockWarn.mockClear();
});

afterEach(() => jest.restoreAllMocks());

describe('notifyBrandOfReturnRequest', () => {
  it('tells the brand owner once, naming the goods and the reason', async () => {
    const inApp = spyInApp();
    const { owner, ret } = await seedReturn();

    await notifyBrandOfReturnRequest(ret);
    await notifyBrandOfReturnRequest(ret);

    expect(inApp).toHaveBeenCalledTimes(1);
    expect(inApp).toHaveBeenCalledWith({
      scope: 'USER',
      target_user_ids: [String(owner._id)],
      title: `Return requested on order ${ret.order_no}`,
      body: `Return ${ret.return_no} is waiting for your decision.`,
      link_url: 'https://partners.duncit.test/ecomm-brand/returns',
      silent: false,
    });
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockSend.mock.calls[0][0]).toMatchObject({
      to: owner.auth.email,
      template: 'ecomm-return-requested',
      category: 'transactional',
      vars: {
        name: 'Kavya',
        return_no: ret.return_no,
        order_no: ret.order_no,
        items: '2 x Leash',
        reason: 'Too small',
        returns_url: 'https://partners.duncit.test/ecomm-brand/returns',
      },
    });
  });

  it('tells nobody about a return with no brand, a brand that is gone, or an owner with no account', async () => {
    const inApp = spyInApp();
    const { brand, ret } = await seedReturn();
    const { ret: brandless } = await seedReturn();
    brandless.brand_ids = [];
    await notifyBrandOfReturnRequest(brandless);
    await EcommBrandModel.updateOne({ _id: brand._id }, { owner_user_id: new Types.ObjectId() });
    await notifyBrandOfReturnRequest(ret);
    await EcommBrandModel.deleteOne({ _id: brand._id });
    await notifyBrandOfReturnRequest(ret);

    expect(inApp).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it('keeps to the app for an owner with no email address', async () => {
    const inApp = spyInApp();
    const { ret } = await seedReturn({});

    await notifyBrandOfReturnRequest(ret);

    expect(inApp).toHaveBeenCalledTimes(1);
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('still emails when the in-app notice fails, and logs no address', async () => {
    spyInApp().mockRejectedValueOnce(new TypeError('inbox down'));
    const { owner, ret } = await seedReturn();
    mockSend.mockRejectedValueOnce(new Error(`rejected ${owner.auth.email}`));

    await expect(notifyBrandOfReturnRequest(ret)).resolves.toBeUndefined();

    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockWarn.mock.calls).toEqual([
      ['podShopReturn', 'brandInApp', { return_no: ret.return_no, error_name: 'TypeError' }],
      ['podShopReturn', 'brandNotify', { return_no: ret.return_no, error_name: 'Error' }],
    ]);
  });
});
