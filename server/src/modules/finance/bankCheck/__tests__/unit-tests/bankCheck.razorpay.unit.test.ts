const gateway = {
  createContact: jest.fn(),
  createFundAccount: jest.fn(),
  createFundAccountValidation: jest.fn(),
  createVpaValidation: jest.fn(),
};
jest.mock('@modules/finance/payout/razorpayX.gateway', () => ({
  createContact: (...a: unknown[]) => gateway.createContact(...a),
  createFundAccount: (...a: unknown[]) => gateway.createFundAccount(...a),
  createFundAccountValidation: (...a: unknown[]) => gateway.createFundAccountValidation(...a),
  createVpaValidation: (...a: unknown[]) => gateway.createVpaValidation(...a),
}));

import { GraphQLError } from 'graphql';
import { brandBank, destinationHash, openValidation, userFacingFailure } from '../../bankCheck.razorpay';

const imps = { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'HDFC0001234', upi_id: '' } as const;
const upi = { payout_method: 'UPI', account_holder_name: 'Asha Rao', account_number: '', ifsc_code: '', upi_id: 'Asha@okhdfc' } as const;
const ids = { reference: 'r', idempotencyKey: 'k', contactReference: 'c' };

describe('openValidation', () => {
  it('walks a bank account through contact, fund account and the ₹1 validation', async () => {
    gateway.createContact.mockResolvedValue('cont_1');
    gateway.createFundAccount.mockResolvedValue('fa_1');
    gateway.createFundAccountValidation.mockResolvedValue({ id: 'fav_1' });
    const result = await openValidation({ bank: imps, ...ids });
    expect(result).toEqual({ contactId: 'cont_1', fundAccountId: 'fa_1', validation: { id: 'fav_1' } });
    expect(gateway.createContact).toHaveBeenCalledWith({ name: 'Asha Rao', reference: 'c' });
    expect(gateway.createFundAccount).toHaveBeenCalledWith('cont_1', {
      kind: 'BANK',
      name: 'Asha Rao',
      account_number: '123456789012',
      ifsc: 'HDFC0001234',
    });
    expect(gateway.createFundAccountValidation).toHaveBeenCalledWith({ fundAccountId: 'fa_1', reference: 'r', idempotencyKey: 'k' });
  });

  it('checks a UPI address in one call', async () => {
    gateway.createVpaValidation.mockResolvedValue({ contactId: 'c', fundAccountId: 'f', validation: { id: 'v' } });
    await openValidation({ bank: upi, ...ids });
    expect(gateway.createVpaValidation).toHaveBeenCalledWith({
      name: 'Asha Rao',
      upiId: 'Asha@okhdfc',
      contactReference: 'c',
      reference: 'r',
      idempotencyKey: 'k',
    });
    expect(gateway.createContact).not.toHaveBeenCalled();
  });
});

describe('userFacingFailure', () => {
  it('passes on what the bank refused when Razorpay answered 400', () => {
    const error = new GraphQLError('RazorpayX rejected the request: Invalid IFSC', { extensions: { razorpay_status: 400 } });
    expect(userFacingFailure(error)).toBe('The bank details were refused: Invalid IFSC');
  });

  it('keeps configuration and network problems out of the message', () => {
    expect(userFacingFailure(new Error('ECONNRESET'))).toBe('We could not check this account right now. Please try again later.');
    const other = new GraphQLError('RazorpayX rejected the request: x', { extensions: { razorpay_status: 401 } });
    expect(userFacingFailure(other)).toBe('We could not check this account right now. Please try again later.');
    const unprefixed = new GraphQLError('boom', { extensions: { razorpay_status: 400 } });
    expect(userFacingFailure(unprefixed)).toBe('We could not check this account right now. Please try again later.');
  });
});

describe('destinationHash', () => {
  it('is the same for IMPS and NEFT to one account, and ignores the name case', () => {
    const neft = { ...imps, payout_method: 'NEFT', account_holder_name: 'ASHA RAO' } as const;
    expect(destinationHash(imps)).toBe(destinationHash(neft));
  });

  it('changes with the account, the IFSC, the holder name and the UPI address', () => {
    const base = destinationHash(imps);
    expect(destinationHash({ ...imps, account_number: '123456789013' })).not.toBe(base);
    expect(destinationHash({ ...imps, ifsc_code: 'HDFC0001235' })).not.toBe(base);
    expect(destinationHash({ ...imps, account_holder_name: 'Someone Else' })).not.toBe(base);
    expect(destinationHash(upi)).not.toBe(destinationHash({ ...upi, upi_id: 'other@okhdfc' }));
  });

  it('reads a UPI address without regard to case', () => {
    expect(destinationHash(upi)).toBe(destinationHash({ ...upi, upi_id: 'asha@OKHDFC' }));
  });
});

describe('brandBank', () => {
  it('pays a brand with an account and IFSC by IMPS', () => {
    expect(brandBank({ account_holder_name: 'Brand', account_number: '1234567890', ifsc_code: 'HDFC0001234', upi_id: 'b@upi' })).toEqual({
      payout_method: 'IMPS',
      account_holder_name: 'Brand',
      account_number: '1234567890',
      ifsc_code: 'HDFC0001234',
      upi_id: 'b@upi',
    });
  });

  it('falls back to UPI, and to empty strings for what the brand never saved', () => {
    expect(brandBank({ account_number: '1234567890' })).toEqual({
      payout_method: 'UPI',
      account_holder_name: '',
      account_number: '1234567890',
      ifsc_code: '',
      upi_id: '',
    });
    expect(brandBank({ account_holder_name: null, account_number: null, ifsc_code: null, upi_id: null }).payout_method).toBe('UPI');
  });
});
