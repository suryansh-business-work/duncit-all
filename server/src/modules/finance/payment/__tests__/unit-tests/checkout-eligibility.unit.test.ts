/**
 * What an account needs before it can pay: one proved way to reach the buyer,
 * the email address or the WhatsApp number. A phone number is never required.
 */
import { UserModel } from '@modules/access/user/user.model';
import { assertCheckoutEligible, missingCheckoutRequirements } from '../../checkout-eligibility';

const found = (user: unknown) =>
  jest.spyOn(UserModel, 'findById').mockReturnValue({ select: jest.fn().mockResolvedValue(user) } as never);

const emailOnly = { auth: { is_email_verified: true } };
const whatsappOnly = { auth: {}, communication: { whatsapp: { verified_at: new Date() } } };
/** A phone on file proves nothing by itself, and neither does an unverified address. */
const nothingProved = {
  auth: { is_email_verified: false, phone: { number: '9876543210' } },
  communication: { whatsapp: { verified_at: null } },
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('missingCheckoutRequirements', () => {
  it.each([
    ['a verified email and no phone at all', emailOnly],
    ['a verified WhatsApp number and no email', whatsappOnly],
  ])('asks for nothing more with %s', (_label, user) => {
    expect(missingCheckoutRequirements(user)).toEqual([]);
  });

  it.each([
    ['neither is proved', nothingProved],
    ['the account is empty', {}],
  ])('asks for one of the two when %s', (_label, user) => {
    expect(missingCheckoutRequirements(user)).toEqual(['CONTACT_VERIFIED']);
  });
});

describe('assertCheckoutEligible', () => {
  it('lets a buyer through on a proved WhatsApp number alone', async () => {
    found(whatsappOnly);
    await expect(assertCheckoutEligible('u1')).resolves.toBeUndefined();
  });

  it('names what is missing', async () => {
    found(nothingProved);
    await expect(assertCheckoutEligible('u1')).rejects.toMatchObject({
      message: 'Verify your email address or WhatsApp number before checking out.',
      extensions: { code: 'CHECKOUT_NOT_ELIGIBLE', missing: ['CONTACT_VERIFIED'] },
    });
  });

  it('answers NOT_FOUND for an account that is gone', async () => {
    found(null);
    await expect(assertCheckoutEligible('u1')).rejects.toMatchObject({
      extensions: { code: 'NOT_FOUND' },
    });
  });
});
