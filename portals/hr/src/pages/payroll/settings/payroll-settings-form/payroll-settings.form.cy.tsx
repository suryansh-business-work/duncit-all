import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../../__tests__/testkit';
import type { PayrollSettingsRecord } from '../../queries';
import { PayrollSettingsForm } from '.';

const SETTINGS: PayrollSettingsRecord = {
  scheduler_enabled: true,
  pay_timing: 'NEXT_MONTH',
  pay_day: 1,
  draft_lead_days: 5,
  payout_mode: 'IMPS',
  payouts_configured: true,
  upcoming: { month: '2026-11', draft_date: '2026-11-26', pay_date: '2026-12-01' },
};

describe('PayrollSettingsForm', () => {
  it('saves the settings it was filled with, as numbers', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    renderWithProviders(<PayrollSettingsForm settings={SETTINGS} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('hr-payroll-settings-pay-day'), { target: { value: '28' } });
    fireEvent.click(screen.getByTestId('hr-payroll-settings-form-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toEqual({ scheduler_enabled: true, pay_timing: 'NEXT_MONTH', pay_day: 28, draft_lead_days: 5, payout_mode: 'IMPS' });
  });

  it('refuses a pay day past 31 and a lead time outside 1 to 20 days', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<PayrollSettingsForm settings={SETTINGS} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('hr-payroll-settings-pay-day'), { target: { value: '32' } });
    fireEvent.change(screen.getByTestId('hr-payroll-settings-lead-days'), { target: { value: '0' } });
    fireEvent.click(screen.getByTestId('hr-payroll-settings-form-save'));
    expect(await screen.findByText('Choose a day from 1 to 31')).toBeInTheDocument();
    expect(screen.getByText('Choose 1 to 20 days')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a fractional pay day', async () => {
    const onSubmit = vi.fn();
    renderWithProviders(<PayrollSettingsForm settings={SETTINGS} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('hr-payroll-settings-pay-day'), { target: { value: '2.5' } });
    fireEvent.click(screen.getByTestId('hr-payroll-settings-form-save'));
    expect(await screen.findByText('Enter a whole number')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the next run the settings point at, and no payouts warning once payouts are set up', () => {
    renderWithProviders(<PayrollSettingsForm settings={SETTINGS} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('hr-payroll-upcoming')).toHaveTextContent('November 2026');
    expect(screen.queryByTestId('hr-payroll-payouts-unconfigured')).not.toBeInTheDocument();
  });

  it('warns that payouts cannot run until the Tech portal has the RazorpayX account', () => {
    renderWithProviders(<PayrollSettingsForm settings={{ ...SETTINGS, payouts_configured: false, upcoming: null }} onSubmit={vi.fn()} />);
    expect(screen.getByTestId('hr-payroll-payouts-unconfigured')).toHaveTextContent('RazorpayX');
    expect(screen.queryByTestId('hr-payroll-upcoming')).not.toBeInTheDocument();
  });
});
