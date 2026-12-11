import { describe, expect, it, beforeEach, vi } from 'vitest';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import DefaultDeductionsPage from '../../src/pages/finance/default-deductions-page';
import { notifySuccess } from './mocks/dialogs';
import { renderWithProviders } from '../testkit';
import {
  deductionSettingsLoadingMock,
  deductionSettingsMock,
  gstRegistrationMock,
  nullDeductionSettings,
  updateDeductionsMock,
  updatePricingDefaultsMock,
} from '../mocks/deductions.mock';

beforeEach(() => {
  (notifySuccess as unknown as { mockClear: () => void }).mockClear();
});

describe('DefaultDeductionsPage', () => {
  it('shows a spinner while loading with no data', () => {
    renderWithProviders(<DefaultDeductionsPage />, { mocks: [gstRegistrationMock(), deductionSettingsLoadingMock()] });
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('renders with empty settings when financeSettings is absent', async () => {
    renderWithProviders(<DefaultDeductionsPage />, { mocks: [gstRegistrationMock(), deductionSettingsMock(null)] });
    expect(await screen.findByText('Default Deductions')).toBeInTheDocument();
  });

  it('defaults every null deduction field to zero', async () => {
    renderWithProviders(<DefaultDeductionsPage />, {
      mocks: [gstRegistrationMock(), deductionSettingsMock(nullDeductionSettings())],
    });
    await screen.findByText('Default Deductions');
    await waitFor(() => expect(screen.getAllByText('0%').length).toBeGreaterThan(0));
  });

  it('maps settings, edits a slider and saves', async () => {
    renderWithProviders(<DefaultDeductionsPage />, {
      mocks: [gstRegistrationMock(), deductionSettingsMock(), updateDeductionsMock()],
    });
    await screen.findByText('Default Deductions');
    const feeSlider = screen.getByLabelText('Platform fee') as HTMLInputElement;
    fireEvent.change(feeSlider, { target: { value: '6' } });

    fireEvent.click(screen.getByRole('button', { name: /save deductions/i }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Default deductions saved'));
  });

  it('surfaces a save error', async () => {
    renderWithProviders(<DefaultDeductionsPage />, {
      mocks: [gstRegistrationMock(), deductionSettingsMock(), updateDeductionsMock({ fail: true })],
    });
    await screen.findByText('Default Deductions');
    fireEvent.click(screen.getByRole('button', { name: /save deductions/i }));
    expect(await screen.findByText('nope')).toBeInTheDocument();
  });

  it('shows the saving state', async () => {
    renderWithProviders(<DefaultDeductionsPage />, {
      mocks: [gstRegistrationMock(), deductionSettingsMock(), updateDeductionsMock({ delay: 60_000 })],
    });
    await screen.findByText('Default Deductions');
    fireEvent.click(screen.getByRole('button', { name: /save deductions/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /saving/i })).toBeDisabled());
  });

  it("explains that Duncit's venue commission is inside the agreed amount or on top, as the pricing switches decide", async () => {
    renderWithProviders(<DefaultDeductionsPage />, { mocks: [gstRegistrationMock(), deductionSettingsMock()] });
    await screen.findByText('Default Deductions');
    expect(screen.getByText(/either comes out of that agreed amount \(the venue receives the rest\) or is added on top of it/)).toBeInTheDocument();
    expect(screen.getByText(/inside it or added on top, as Venue offer pricing decides/)).toBeInTheDocument();
    expect(screen.queryByText(/venue commission is added on top of that agreed amount/)).not.toBeInTheDocument();
  });
});

describe('Default Deductions › Venue offer pricing', () => {
  const GST = 'Venue GST included in the price';
  const COMMISSION = 'Duncit commission included in the price';
  const card = () => within(screen.getByTestId('venue-pricing-defaults'));
  const savePricing = () => card().getByRole('button', { name: 'Save pricing' });

  beforeEach(() => {
    (notifySuccess as unknown as { mockClear: () => void }).mockClear();
  });

  it("shows Finance's two defaults in their saved positions, each with its hint and an info button", async () => {
    renderWithProviders(<DefaultDeductionsPage />, { mocks: [gstRegistrationMock(), deductionSettingsMock()] });
    expect(await screen.findByRole('form', { name: 'Venue offer pricing' })).toBeInTheDocument();
    expect(card().getByText('Used for every venue offer when neither the host nor the venue has its own setting.')).toBeInTheDocument();
    // The mock's saved defaults: GST inside the price, the commission on top.
    expect(card().getByRole('switch', { name: GST })).toBeChecked();
    expect(card().getByRole('switch', { name: GST })).toHaveAccessibleDescription('On: the offered price already includes the venue’s GST.');
    expect(card().getByRole('switch', { name: COMMISSION })).not.toBeChecked();
    expect(card().getByRole('switch', { name: COMMISSION })).toHaveAccessibleDescription(
      'Off: Duncit’s commission is added on top of the offered price.',
    );
    expect(card().getAllByRole('button', { name: 'Why this setting?' })).toHaveLength(2);
    // Finance's defaults have nothing above them to follow.
    expect(card().queryByRole('checkbox')).not.toBeInTheDocument();
    expect(savePricing()).toBeDisabled();
  });

  it('saves only the two switches through updateFinanceSettings and confirms it', async () => {
    const save = updatePricingDefaultsMock();
    renderWithProviders(<DefaultDeductionsPage />, { mocks: [gstRegistrationMock(), deductionSettingsMock(), save.mock] });
    fireEvent.click(await screen.findByRole('switch', { name: GST }));
    expect(card().getByRole('switch', { name: GST })).toHaveAccessibleDescription(
      'Off: the venue’s GST is added on top of the offered price.',
    );
    await waitFor(() => expect(savePricing()).toBeEnabled());
    fireEvent.click(savePricing());

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Pricing settings saved'));
    expect(save.calls).toEqual([{ input: { venue_gst_inclusive: false, venue_commission_inclusive: false } }]);
    // Saved as shown, so there is nothing left to save.
    await waitFor(() => expect(savePricing()).toBeDisabled());
    expect(card().getByRole('switch', { name: GST })).not.toBeChecked();
  });

  it("shows the server's refusal in the card and logs it, confirming nothing", async () => {
    const warn = vi.spyOn(logs.portal.finance, 'warn').mockImplementation(() => undefined);
    const save = updatePricingDefaultsMock({ fail: 'Only Finance can change the defaults' });
    renderWithProviders(<DefaultDeductionsPage />, { mocks: [gstRegistrationMock(), deductionSettingsMock(), save.mock] });
    fireEvent.click(await screen.findByRole('switch', { name: COMMISSION }));
    await waitFor(() => expect(savePricing()).toBeEnabled());
    fireEvent.click(savePricing());

    expect(await card().findByText('Only Finance can change the defaults')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('VenuePricingDefaultsCard', 'save', expect.objectContaining({ error: expect.anything() }));
    expect(savePricing()).toBeEnabled();
    warn.mockRestore();
  });

  it('says the pricing settings could not load when Finance settings carry no switches', async () => {
    renderWithProviders(<DefaultDeductionsPage />, { mocks: [gstRegistrationMock(), deductionSettingsMock(null)] });
    await screen.findByText('Default Deductions');
    expect(card().getByText('Could not load the pricing settings. Please try again.')).toBeInTheDocument();
    expect(card().queryByRole('switch')).not.toBeInTheDocument();
  });

  it('never guesses a switch the settings row does not carry: one missing reads as not loaded', async () => {
    renderWithProviders(<DefaultDeductionsPage />, {
      mocks: [gstRegistrationMock(), deductionSettingsMock({ ...nullDeductionSettings(), venue_commission_inclusive: null })],
    });
    await screen.findByText('Default Deductions');
    expect(card().getByText('Could not load the pricing settings. Please try again.')).toBeInTheDocument();
    expect(card().queryByRole('switch', { name: GST })).not.toBeInTheDocument();
  });
});
