const envValue = jest.fn();
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: (...a: unknown[]) => envValue(...a) }));
jest.mock('@modules/finance/payment/razorpay.gateway', () => ({
  getRazorpayKeys: async () => {
    throw new Error('Razorpay is not configured. Add the keys in the Tech portal.');
  },
}));
jest.mock('@modules/platform/envEntry/envEntry.model', () => ({ EnvEntryModel: {} }));

import { payoutSetupGaps } from '../../razorpayX.gateway';

describe('payoutSetupGaps without Razorpay keys', () => {
  it('names the keys as well as the account number', async () => {
    envValue.mockResolvedValue('');
    expect(await payoutSetupGaps()).toEqual(['RAZORPAY_KEYS', 'RAZORPAYX_ACCOUNT_NUMBER']);
    envValue.mockResolvedValue('7878780080316316');
    expect(await payoutSetupGaps()).toEqual(['RAZORPAY_KEYS']);
  });
});
