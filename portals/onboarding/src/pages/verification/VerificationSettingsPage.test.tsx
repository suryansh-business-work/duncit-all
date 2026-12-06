import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { GraphQLError } from 'graphql';
import VerificationSettingsPage from './VerificationSettingsPage';
import { UPDATE_VERIFICATION_SETTINGS, VERIFICATION_SETTINGS, type VerificationSettings } from './verification-settings';

const dialogsMock = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess: dialogsMock.notifySuccess,
  notifyError: dialogsMock.notifyError,
}));

const vendor = (name: 'SANDBOX' | 'CASHFREE' | 'SUREPASS', over: Partial<VerificationSettings['vendors'][number]> = {}) => ({
  __typename: 'KycVendorStatus',
  vendor: name,
  configured: true,
  test_mode: true,
  aadhaar_otp: name !== 'CASHFREE',
  ...over,
});

const saved = {
  __typename: 'VerificationSettings',
  kyc_vendor: 'NONE',
  kyc_vendor_daily_attempts: 3,
  bank_verification_daily_attempts: 3,
  vendors: [vendor('SANDBOX'), vendor('CASHFREE', { test_mode: false }), vendor('SUREPASS', { configured: false })],
  updated_at: null,
};

const settingsMock = (opts: { failWith?: string; data?: typeof saved } = {}): MockedResponse => ({
  request: { query: VERIFICATION_SETTINGS },
  ...(opts.failWith
    ? { result: { errors: [new GraphQLError(opts.failWith)] } }
    : { result: { data: { verificationSettings: opts.data ?? saved } } }),
  maxUsageCount: 3,
});

const input = { kyc_vendor: 'SANDBOX', kyc_vendor_daily_attempts: 5, bank_verification_daily_attempts: 3 };
const updateMock = (failWith?: string): MockedResponse => ({
  request: { query: UPDATE_VERIFICATION_SETTINGS, variables: { input } },
  ...(failWith
    ? { result: { errors: [new GraphQLError(failWith)] } }
    : { result: { data: { updateVerificationSettings: { ...saved, kyc_vendor: 'SANDBOX', kyc_vendor_daily_attempts: 5 } } } }),
});

const renderPage = (mocks: MockedResponse[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <VerificationSettingsPage />
    </MockedProvider>,
  );

const radio = (testId: string) => screen.getByTestId(testId).querySelector('input') as HTMLInputElement;

afterEach(() => {
  vi.clearAllMocks();
});

describe('VerificationSettingsPage', () => {
  it('shows one radio per vendor, with its keys, mode and what it cannot do', async () => {
    renderPage([settingsMock()]);
    await screen.findByTestId('verification-settings-form');

    expect(radio('kyc-vendor-NONE')).toBeChecked();
    expect(screen.getByTestId('kyc-vendor-SANDBOX')).toHaveTextContent('Keys added');
    expect(screen.getByTestId('kyc-vendor-SANDBOX')).toHaveTextContent('Test mode');
    expect(screen.getByTestId('kyc-vendor-CASHFREE')).toHaveTextContent('Live');
    expect(screen.getByTestId('kyc-vendor-CASHFREE')).toHaveTextContent('No Aadhaar OTP — Aadhaar stays a manual review');
    expect(radio('kyc-vendor-CASHFREE')).toHaveAttribute('aria-describedby', 'kyc-vendor-CASHFREE-hint');
    expect(radio('kyc-vendor-SANDBOX')).not.toHaveAttribute('aria-describedby');
    expect(screen.getByTestId('kyc-vendor-SUREPASS')).toHaveTextContent('Add the keys in Tech › Environment › KYC verification first');
    expect(radio('kyc-vendor-SUREPASS')).toBeDisabled();
    expect(screen.getByTestId('cap-kyc_vendor_daily_attempts')).toHaveValue(3);
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('switches to one vendor, saves the caps, and says so', async () => {
    renderPage([settingsMock(), updateMock(), settingsMock()]);
    await screen.findByTestId('verification-settings-form');
    fireEvent.click(radio('kyc-vendor-SANDBOX'));
    fireEvent.change(screen.getByTestId('cap-kyc_vendor_daily_attempts'), { target: { value: '5' } });
    expect(radio('kyc-vendor-NONE')).not.toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(dialogsMock.notifySuccess).toHaveBeenCalledWith('Verification settings saved.'));
  });

  it('names a cap outside 1 to 10, or left blank, and sends nothing', async () => {
    renderPage([settingsMock()]);
    await screen.findByTestId('verification-settings-form');
    const cap = screen.getByTestId('cap-bank_verification_daily_attempts');
    fireEvent.change(cap, { target: { value: '11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a whole number from 1 to 10.')).toBeInTheDocument();

    fireEvent.change(cap, { target: { value: '' } });
    expect(cap).toHaveValue(null);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Enter a whole number from 1 to 10.')).toBeInTheDocument();
    expect(dialogsMock.notifySuccess).not.toHaveBeenCalled();
  });

  it('shows a refused save on the page and in a toast', async () => {
    renderPage([settingsMock(), updateMock('Add the SANDBOX keys first')]);
    await screen.findByTestId('verification-settings-form');
    fireEvent.click(radio('kyc-vendor-SANDBOX'));
    fireEvent.change(screen.getByTestId('cap-kyc_vendor_daily_attempts'), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByTestId('verification-settings-error')).toHaveTextContent('Add the SANDBOX keys first');
    expect(dialogsMock.notifyError).toHaveBeenCalledWith('Add the SANDBOX keys first');
  });

  it('shows why the settings could not be loaded', async () => {
    renderPage([settingsMock({ failWith: 'Not allowed' })]);
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Not allowed');
    expect(screen.queryByTestId('verification-settings-form')).not.toBeInTheDocument();
  });
});
