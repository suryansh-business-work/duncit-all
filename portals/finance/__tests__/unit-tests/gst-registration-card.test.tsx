import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { logs } from '@duncit/logs';
import GstRegistrationCard from '../../src/pages/finance/default-deductions-page/GstRegistrationCard';
import { notifySuccess } from './mocks/dialogs';
import { renderWithProviders } from '../testkit';
import { gstRegistrationMock, makeGstRegistration, updateGstRegistrationMock } from '../mocks/deductions.mock';

const SWITCH = 'Duncit is GST-registered';
const card = () => within(screen.getByTestId('gst-registration'));
const toggle = () => screen.getByRole('switch', { name: SWITCH });
const gstin = () => screen.getByRole('textbox', { name: /GSTIN/ });
const rate = () => screen.getByRole('spinbutton', { name: /GST on tickets/ });
const save = () => screen.getByRole('button', { name: 'Save GST settings' });

const NOT_REGISTERED = makeGstRegistration({ registered: false, gstin: '', gst_pct: 18, effective_gst_pct: 0 });

beforeEach(() => {
  (notifySuccess as unknown as { mockClear: () => void }).mockClear();
});

describe('GstRegistrationCard — reading', () => {
  it('shows that it is loading until the settings arrive', () => {
    renderWithProviders(<GstRegistrationCard />, { mocks: [gstRegistrationMock({ delay: 60_000 })] });
    expect(screen.getByRole('status', { name: 'Loading the GST settings' })).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('shows a registered Duncit: the rate it charges, each field with its hint and an info button', async () => {
    renderWithProviders(<GstRegistrationCard />, { mocks: [gstRegistrationMock()] });
    expect(await screen.findByText('New bills are charged 18% GST.')).toBeInTheDocument();
    expect(toggle()).toBeChecked();
    expect(toggle()).toHaveAccessibleDescription(
      'On: new bills are charged GST at the rate below and invoices are tax invoices with the GSTIN.',
    );
    expect(gstin()).toHaveValue('27AAAAA0000A1Z5');
    expect(gstin()).toBeRequired();
    expect(card().getByText('15 characters, for example 27AAAAA0000A1Z5. Printed on every tax invoice.')).toBeInTheDocument();
    expect(rate()).toHaveValue(18);
    expect(card().getByText(/From 0 to 50\. Used only while Duncit is GST-registered\./)).toBeInTheDocument();
    expect(card().getAllByRole('button', { name: 'Why this setting?' })).toHaveLength(3);
    expect(save()).toBeDisabled();
  });

  it('shows an unregistered Duncit charging no GST, the GSTIN optional', async () => {
    renderWithProviders(<GstRegistrationCard />, { mocks: [gstRegistrationMock({ row: NOT_REGISTERED })] });
    expect(await screen.findByText('No GST is charged on new bills.')).toBeInTheDocument();
    expect(toggle()).not.toBeChecked();
    expect(toggle()).toHaveAccessibleDescription('Off: no GST is charged on new bills and invoices carry no GSTIN.');
    expect(gstin()).not.toBeRequired();
  });

  it('warns when GST is being charged with no GSTIN on file', async () => {
    renderWithProviders(<GstRegistrationCard />, {
      mocks: [gstRegistrationMock({ row: makeGstRegistration({ gstin: '', collecting_without_gstin: true }) })],
    });
    expect(await screen.findByText(/GST is being charged but no valid GSTIN is on file/)).toBeInTheDocument();
    expect(screen.queryByText('New bills are charged 18% GST.')).not.toBeInTheDocument();
  });

  it("shows the server's reason when the settings cannot load, and Try again reads them again", async () => {
    renderWithProviders(<GstRegistrationCard />, {
      mocks: [
        { ...gstRegistrationMock({ fail: 'Finance access needed' }), maxUsageCount: 1 },
        { ...gstRegistrationMock({ fail: 'Still no access' }), maxUsageCount: 1 },
        gstRegistrationMock(),
      ],
    });
    expect(await card().findByText('Finance access needed')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    // A retry that fails again keeps the alert up, with the new reason.
    fireEvent.click(card().getByRole('button', { name: 'Try again' }));
    expect(await card().findByText('Still no access')).toBeInTheDocument();
    fireEvent.click(card().getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('switch', { name: SWITCH })).toBeChecked();
  });
});

describe('GstRegistrationCard — saving', () => {
  it('turns GST off: warns what changes, sends the switch with the stored GSTIN and rate, then reads charging none', async () => {
    const stored = { ...NOT_REGISTERED, gstin: '27AAAAA0000A1Z5' };
    const update = updateGstRegistrationMock({ row: stored });
    renderWithProviders(<GstRegistrationCard />, {
      mocks: [{ ...gstRegistrationMock(), maxUsageCount: 1 }, update.mock, gstRegistrationMock({ row: stored })],
    });
    fireEvent.click(await screen.findByRole('switch', { name: SWITCH }));
    expect(screen.getByTestId('gst-registration-change')).toHaveTextContent(
      'Saving turns GST off: new bills will carry no GST from now. Bills already paid keep the GST they were charged.',
    );
    await waitFor(() => expect(save()).toBeEnabled());
    fireEvent.click(save());

    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('GST settings saved'));
    expect(update.calls).toEqual([{ input: { registered: false, gstin: '27AAAAA0000A1Z5', gst_pct: 18 } }]);
    // The card re-reads what the server stored, and the form re-opens clean on it.
    expect(await screen.findByText('No GST is charged on new bills.')).toBeInTheDocument();
    await waitFor(() => expect(save()).toBeDisabled());
    expect(screen.queryByTestId('gst-registration-change')).not.toBeInTheDocument();
  });

  it('turns GST on only with a GSTIN, sending it upper-cased with the rate typed', async () => {
    const update = updateGstRegistrationMock();
    renderWithProviders(<GstRegistrationCard />, {
      mocks: [{ ...gstRegistrationMock({ row: NOT_REGISTERED }), maxUsageCount: 1 }, update.mock, gstRegistrationMock()],
    });
    fireEvent.click(await screen.findByRole('switch', { name: SWITCH }));
    expect(screen.getByTestId('gst-registration-change')).toHaveTextContent(/Saving turns GST on: new bills will be charged 18% GST from now/);
    fireEvent.click(save());
    expect(await screen.findByText('Enter the GSTIN to turn GST on')).toBeInTheDocument();
    expect(update.calls).toHaveLength(0);

    fireEvent.change(gstin(), { target: { value: ' 27aaaaa0000a1z5 ' } });
    fireEvent.change(rate(), { target: { value: '12' } });
    expect(screen.getByTestId('gst-registration-change')).toHaveTextContent(/charged 12% GST from now/);
    fireEvent.click(save());
    await waitFor(() => expect(update.calls).toEqual([{ input: { registered: true, gstin: '27AAAAA0000A1Z5', gst_pct: 12 } }]));
    expect(await screen.findByText('New bills are charged 18% GST.')).toBeInTheDocument();
  });

  it('refuses a malformed GSTIN and a rate outside 0 to 50, sending nothing', async () => {
    const update = updateGstRegistrationMock();
    renderWithProviders(<GstRegistrationCard />, { mocks: [gstRegistrationMock(), update.mock] });
    await screen.findByRole('switch', { name: SWITCH });
    fireEvent.change(gstin(), { target: { value: '27AAAAA0000A1Z' } });
    fireEvent.change(rate(), { target: { value: '51' } });
    fireEvent.click(save());
    expect(await screen.findByText('Enter a valid 15-character GSTIN')).toBeInTheDocument();
    expect(screen.getByText('Enter a percent from 0 to 50')).toBeInTheDocument();
    expect(gstin()).toHaveAttribute('aria-invalid', 'true');
    expect(update.calls).toHaveLength(0);
  });

  it("shows the server's refusal in the form and logs it, confirming nothing", async () => {
    const warn = vi.spyOn(logs.portal.finance, 'warn').mockImplementation(() => undefined);
    const update = updateGstRegistrationMock({ fail: 'Turn off GST registration before removing the GSTIN' });
    renderWithProviders(<GstRegistrationCard />, { mocks: [gstRegistrationMock(), update.mock] });
    await screen.findByRole('switch', { name: SWITCH });
    fireEvent.change(rate(), { target: { value: '5' } });
    fireEvent.click(save());

    expect(await screen.findByTestId('gst-registration-error')).toHaveTextContent('Turn off GST registration before removing the GSTIN');
    expect(notifySuccess).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('GstRegistrationCard', 'save', expect.objectContaining({ error: expect.anything() }));
    expect(save()).toBeEnabled();
    warn.mockRestore();
  });
});
