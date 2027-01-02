import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { logs } from '@duncit/logs';
import CommissionGstNote from './CommissionGstNote';
import { renderWithProviders } from '../../../__tests__/render';
import { commissionGstTermsMock } from '../../../__tests__/product-fixtures';

const note = () => screen.findByTestId('commission-gst-note');

describe('CommissionGstNote', () => {
  it('says the GST is inside the commission', async () => {
    renderWithProviders(<CommissionGstNote />, { mocks: [commissionGstTermsMock()] });
    expect((await note()).textContent).toBe(
      'GST of 18% is included in Duncit’s commission. Nothing extra is taken from your payout.'
    );
  });

  it('warns that the GST on top is also taken from the payout', async () => {
    renderWithProviders(<CommissionGstNote />, { mocks: [commissionGstTermsMock({ on_top: true, rate_pct: 12 })] });
    const alert = await note();
    expect(alert.textContent).toBe(
      'GST of 12% is charged on top of Duncit’s commission and is also taken from your payout.'
    );
    expect(alert.className).toContain('Warning');
  });

  it('says nothing while no GST is charged', async () => {
    const mock = commissionGstTermsMock({ charged: false });
    const answered = vi.fn(() => mock.result);
    renderWithProviders(<CommissionGstNote />, { mocks: [{ ...mock, result: answered }] });
    await waitFor(() => expect(answered).toHaveBeenCalled());
    expect(screen.queryByTestId('commission-gst-note')).toBeNull();
  });

  it('logs a failed read and shows no claim about the GST', async () => {
    const warn = vi.spyOn(logs.portal['partners-app'], 'warn');
    renderWithProviders(<CommissionGstNote />, {
      mocks: [{ request: commissionGstTermsMock().request, error: new Error('network down') }],
    });
    await waitFor(() => expect(warn).toHaveBeenCalledWith('CommissionGstNote', 'load', { error: expect.any(Error) }));
    expect(screen.queryByTestId('commission-gst-note')).toBeNull();
    warn.mockRestore();
  });
});
