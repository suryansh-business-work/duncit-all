import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import VerificationSettingsForm from './verification-settings.form';
import { makeVerificationSettingsSchema, valuesFrom, type VerificationSettings } from './verification-settings.types';

/** Reads the key and its vars back, so a message names the rule it came from. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}(${JSON.stringify(options.vars)})` : key);
const schema = makeVerificationSettingsSchema(t);
const CAP_MESSAGE = 'onboarding.verificationPage.capInvalid({"min":1,"max":10})';

const settings: VerificationSettings = {
  kyc_vendor: 'NONE',
  kyc_vendor_daily_attempts: 3,
  bank_verification_daily_attempts: 3,
  vendors: [
    { vendor: 'SANDBOX', configured: true, test_mode: true, aadhaar_otp: true },
    { vendor: 'CASHFREE', configured: true, test_mode: false, aadhaar_otp: false },
    { vendor: 'SUREPASS', configured: false, test_mode: true, aadhaar_otp: true },
  ],
  updated_at: null,
};

const errorsOf = (input: Record<string, unknown>) => {
  const result = schema.safeParse(input);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]));
};

describe('makeVerificationSettingsSchema', () => {
  it.each(['NONE', 'SANDBOX', 'CASHFREE', 'SUREPASS'])('accepts the %s vendor mode', (mode) => {
    expect(errorsOf({ kyc_vendor: mode, kyc_vendor_daily_attempts: 1, bank_verification_daily_attempts: 10 })).toEqual({});
  });

  it('refuses a vendor the server does not know', () => {
    expect(Object.keys(errorsOf({ kyc_vendor: 'DIGILOCKER', kyc_vendor_daily_attempts: 3, bank_verification_daily_attempts: 3 }))).toEqual(['kyc_vendor']);
  });

  // 0 would switch the checks off without saying so; more than 10 lets one person run up the vendor's bill.
  it.each([[0], [11], [2.5], [Number.NaN]])('refuses a cap of %s with the 1 to 10 message', (cap) => {
    expect(errorsOf({ kyc_vendor: 'NONE', kyc_vendor_daily_attempts: cap, bank_verification_daily_attempts: 3 })).toEqual({
      kyc_vendor_daily_attempts: CAP_MESSAGE,
    });
  });

  it('seeds the form from what the server holds, without the vendor statuses', () => {
    expect(valuesFrom(settings)).toEqual({ kyc_vendor: 'NONE', kyc_vendor_daily_attempts: 3, bank_verification_daily_attempts: 3 });
  });
});

describe('VerificationSettingsForm', () => {
  const radio = (testId: string) => screen.getByTestId(testId).querySelector('input') as HTMLInputElement;

  it('keeps Save off until something changes, then sends the picked vendor and the caps as numbers', async () => {
    const onSubmit = vi.fn();
    render(<VerificationSettingsForm settings={settings} saving={false} onSubmit={onSubmit} />);
    const save = screen.getByTestId('verification-settings-save');
    expect(save).toBeDisabled();

    fireEvent.click(radio('kyc-vendor-CASHFREE'));
    fireEvent.change(screen.getByTestId('cap-bank_verification_daily_attempts'), { target: { value: '7' } });
    fireEvent.click(save);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ kyc_vendor: 'CASHFREE', kyc_vendor_daily_attempts: 3, bank_verification_daily_attempts: 7 });
  });

  it('cannot pick a vendor whose keys are missing', () => {
    render(<VerificationSettingsForm settings={settings} saving={false} onSubmit={vi.fn()} />);
    expect(radio('kyc-vendor-SUREPASS')).toBeDisabled();
    expect(radio('kyc-vendor-SANDBOX')).not.toBeDisabled();
  });

  it('holds Save while a save is running', () => {
    render(<VerificationSettingsForm settings={{ ...settings, kyc_vendor: 'SANDBOX' }} saving onSubmit={vi.fn()} />);
    expect(screen.getByTestId('verification-settings-save')).toBeDisabled();
    expect(radio('kyc-vendor-SANDBOX')).toBeChecked();
  });
});
