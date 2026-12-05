import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns, settled } from '../campaign-testkit';
import { applyObservedMock, makeObserved, makeRates, makeWallet, observedRatesMock, ratesMock, updateRatesMock, walletCardMock } from '../mocks/whatsapp-campaigns.mock';

vi.mock('@duncit/table', () => import('./table-mock'));
const userCtx = vi.hoisted(() => ({ roles: ['MARKETING_MANAGER'] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/user-context')>()),
  useUserData: () => ({ user: { user_id: 'u1', roles: userCtx.roles } }),
}));
const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import WhatsappRatesPanel from '../../src/pages/campaigns/settings/WhatsappRatesPanel';

const renderPanel = (mocks: MockedResponse[] = [ratesMock(), walletCardMock()], readOnly = false) => renderCampaigns(<WhatsappRatesPanel readOnly={readOnly} />, { mocks });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const rate = (name: string) => screen.findByRole('spinbutton', { name });
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const saveButton = () => screen.getByRole('button', { name: 'Save rates' });

beforeEach(() => {
  vi.clearAllMocks();
  userCtx.roles = ['MARKETING_MANAGER'];
});

describe('the AiSensy wallet', () => {
  it('is what it holds and what AiSensy says of the number', async () => {
    renderPanel();
    expect(await screen.findByTestId('wallet-balance')).toHaveTextContent('₹5,000.00');
    const facts = screen.getByTestId('wallet-facts');
    expect(facts).toHaveTextContent('NumberDuncit · 919876500000');
    expect(facts).toHaveTextContent('StatusCONNECTED');
    expect(facts).toHaveTextContent('QualityHigh');
    expect(facts).toHaveTextContent('Messaging tierTIER_1K');
    expect(facts).toHaveTextContent('People a day1,000');
    expect(screen.getByRole('button', { name: 'Unique recipients per rolling 24h, shared across the business portfolio.' })).toBeInTheDocument();
    expect(facts).toHaveTextContent('AiSensy planPRO');
    expect(facts).toHaveTextContent('Renews on31 Dec 2026');
    expect(facts).toHaveTextContent('Active users this month120 of 1,000');
    expect(await screen.findByText('Checked 30 Nov 2026 · 11:30')).toBeInTheDocument();
  });

  it('says only what AiSensy said', async () => {
    renderPanel([ratesMock(), walletCardMock(makeWallet({ number: '', name: '', status: '', quality: '', tier: '', daily_limit: null, daily_limit_state: 'UNKNOWN', plan: '', plan_renews_on: 'soon', active_users: 7, active_users_quota: 0 }))]);
    const facts = await screen.findByTestId('wallet-facts');
    for (const empty of ['Number—', 'Status—', 'Quality—', 'Messaging tier—', 'AiSensy plan—', 'People a dayUnknown', 'Renews onsoon', 'Active users this month7']) expect(facts).toHaveTextContent(empty);
  });

  it('shows AiSensy’s own word for a tier it cannot read, and no number made of it', async () => {
    renderPanel([ratesMock(), walletCardMock(makeWallet({ tier: 'tier_2', daily_limit: null, daily_limit_state: 'UNKNOWN' }))]);
    const facts = await screen.findByTestId('wallet-facts');
    expect(facts).toHaveTextContent('Messaging tiertier_2');
    expect(facts).toHaveTextContent('People a dayUnknown');
  });

  it('has no day it renews on when AiSensy names none', async () => {
    renderPanel([ratesMock(), walletCardMock(makeWallet({ plan_renews_on: '' }))]);
    expect(await screen.findByTestId('wallet-facts')).toHaveTextContent('Renews on—');
  });

  it('warns when it is low', async () => {
    renderPanel([ratesMock(), walletCardMock(makeWallet({ balance: 400, low: true }))]);
    expect(await screen.findByText('The wallet is at or below ₹500.00. Add credit in AiSensy.')).toBeInTheDocument();
    expect(screen.getByTestId('wallet-balance')).toHaveTextContent('₹400.00');
  });

  it('says why it cannot be shown', async () => {
    const first = renderPanel([ratesMock(), walletCardMock(makeWallet({ configured: false, error: 'NOT_CONFIGURED' }))]);
    expect(await screen.findByText('The wallet cannot be shown: add the AiSensy Project ID and Project API Key in the Tech portal.')).toBeInTheDocument();
    expect(screen.queryByTestId('wallet-balance')).not.toBeInTheDocument();
    first.unmount();
    renderPanel([ratesMock(), walletCardMock(undefined, { failWith: 'Not for this seat' })]);
    expect(await screen.findByText('Not for this seat')).toBeInTheDocument();
  });

  it('is read from AiSensy again when that is asked for', async () => {
    const onRequest = vi.fn();
    renderPanel([ratesMock(), walletCardMock(undefined, { when: ({ fresh }) => fresh === false }), walletCardMock(makeWallet({ balance: 9_000 }), { when: ({ fresh }) => fresh === true, onRequest })]);
    await screen.findByTestId('wallet-balance');
    press('Refresh wallet');
    await waitFor(() => expect(screen.getByTestId('wallet-balance')).toHaveTextContent('₹9,000.00'));
    expect(onRequest).toHaveBeenCalledWith({ fresh: true });
  });

  it('says when it could not be read again', async () => {
    renderPanel([ratesMock(), walletCardMock(undefined, { times: 1 }), walletCardMock(undefined, { failWith: 'AiSensy is away' })]);
    await screen.findByTestId('wallet-balance');
    press('Refresh wallet');
    await waitFor(() => expect(toasts.notifyError).toHaveBeenCalledWith('AiSensy is away'));
  });
});

describe('the rates', () => {
  it('are what each kind costs, where that is from, and what a thousand come to', async () => {
    renderPanel();
    expect(await rate('Marketing, per message')).toHaveValue(1.09);
    expect(await rate('Utility, per message')).toHaveValue(0.145);
    expect(await rate('Authentication, per message')).toHaveValue(0);
    expect(await rate('Service, per message')).toHaveValue(0);
    expect(await rate('Fee on top, per message')).toHaveValue(0);
    expect(await rate('Tax (%)')).toHaveValue(18);
    expect(await rate('Marketing messages per person per week')).toHaveValue(2);
    expect(screen.getByRole('textbox', { name: 'Currency symbol' })).toHaveValue('₹');
    expect(await screen.findByText('Set by hand, 28 Nov 2026 · 10:00.')).toBeInTheDocument();
    expect(screen.getByTestId('rates-example')).toHaveTextContent('1,000 marketing messages cost ₹1,286.20, tax included.');
    expect(saveButton()).toBeDisabled();
  });

  it('are changed by hand, sending what was changed', async () => {
    const onRequest = vi.fn();
    renderPanel([ratesMock(), walletCardMock(), updateRatesMock(makeRates({ marketing_per_msg: 1.2, updated_at: '2026-11-30T06:00:00.000Z' }), { onRequest })]);
    type(await rate('Marketing, per message'), '1.2');
    type(screen.getByRole('textbox', { name: 'Currency symbol' }), 'Rs.');
    expect(screen.getByTestId('rates-example')).toHaveTextContent('Rs.1,416.00');
    await waitFor(() => expect(saveButton()).toBeEnabled());
    fireEvent.click(saveButton());
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Rates saved. Past campaigns keep what they cost.'));
    expect(onRequest).toHaveBeenCalledWith({ input: { marketing_per_msg: 1.2, currency_symbol: 'Rs.' } });
    // What the server answered is what is there now.
    expect(await screen.findByText('Set by hand, 30 Nov 2026 · 11:30.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Currency symbol' })).toHaveValue('₹');
    await waitFor(() => expect(saveButton()).toBeDisabled());
  });

  it('say what is wrong with one as it is typed, and make no sum of it', async () => {
    renderPanel();
    type(await rate('Tax (%)'), '101');
    expect(await screen.findByText('Enter a number from 0 to 100')).toBeInTheDocument();
    type(await rate('Marketing, per message'), '1e308');
    await waitFor(() => expect(screen.queryByTestId('rates-example')).not.toBeInTheDocument());
  });

  it('say why they could not be saved', async () => {
    renderPanel([ratesMock(), walletCardMock(), updateRatesMock(undefined, { failWith: 'marketing_per_msg: Too big' })]);
    type(await rate('Marketing, per message'), '2');
    await waitFor(() => expect(saveButton()).toBeEnabled());
    fireEvent.click(saveButton());
    expect(await screen.findByText('marketing_per_msg: Too big')).toBeInTheDocument();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('are only read by a seat that may not change them', async () => {
    userCtx.roles = ['CITY_ADMIN'];
    renderPanel([ratesMock(), walletCardMock(), observedRatesMock()], true);
    expect(await rate('Marketing, per message')).toBeDisabled();
    expect(screen.getByText('Only a marketing or communications manager can change the rates.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save rates' })).not.toBeInTheDocument();
    press('Read the bills');
    await screen.findByTestId('table-row');
    expect(screen.queryByRole('button', { name: 'Apply these rates' })).not.toBeInTheDocument();
  });

  it('are changed by the communications manager too, who may not change the settings', async () => {
    userCtx.roles = ['COMMUNICATIONS_MANAGER'];
    renderPanel([ratesMock(), walletCardMock()], true);
    expect(await rate('Marketing, per message')).toBeEnabled();
    expect(saveButton()).toBeInTheDocument();
  });

  it('say when they cannot be read', async () => {
    renderPanel([ratesMock(undefined, { failWith: 'No rates today' }), walletCardMock()]);
    expect(await screen.findByText('No rates today')).toBeInTheDocument();
  });
});

describe('AiSensy’s bills', () => {
  const cells = (row: HTMLElement) => ['category', 'messages', 'spent', 'per_message', 'saved', 'drift'].map((field) => within(row).getByTestId(`cell-${field}`).textContent);

  it('are read when that is asked for, beside what is saved', async () => {
    const onRequest = vi.fn();
    const rows = [makeObserved(), makeObserved({ category: 'UTILITY', messages: 1_500, spent: 300, per_message: 0.2 }), makeObserved({ category: 'SERVICE', messages: 5, spent: 1, per_message: 0.2 }), makeObserved({ category: 'REFERRAL', messages: 1, spent: 1, per_message: 1 })];
    renderPanel([ratesMock(), walletCardMock(), observedRatesMock(rows, { onRequest })]);
    await screen.findByTestId('whatsapp-rates');
    expect(onRequest).not.toHaveBeenCalled();
    press('Read the bills');
    expect(screen.getByRole('progressbar', { name: 'Reading AiSensy’s bills. This can take a minute.' })).toBeInTheDocument();
    const [marketing, utility, service, unknown] = await screen.findAllByTestId('table-row');
    expect(onRequest).toHaveBeenCalledWith({ days: 30 });
    expect(cells(marketing)).toEqual(['Marketing', '200', '₹156.92', '₹0.7846', '₹1.09', '-28%']);
    expect(cells(utility)).toEqual(['Utility', '1,500', '₹300.00', '₹0.20', '₹0.145', '+37.9%']);
    expect(cells(service)).toEqual(['Service', '5', '₹1.00', '₹0.20', '₹0.00', '—']);
    expect(cells(unknown)).toEqual(['REFERRAL', '1', '₹1.00', '₹1.00', '—', '—']);
  });

  it('are read for as long as was chosen, and not shown under another length of time', async () => {
    const onRequest = vi.fn();
    renderPanel([ratesMock(), walletCardMock(), observedRatesMock(undefined, { onRequest })]);
    await screen.findByTestId('whatsapp-rates');
    press('Read the bills');
    await screen.findByTestId('table-row');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Window' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Last 7 days' }));
    await waitFor(() => expect(screen.queryByTestId('table-row')).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Apply these rates' })).not.toBeInTheDocument();
    press('Read the bills');
    await screen.findByTestId('table-row');
    expect(onRequest).toHaveBeenLastCalledWith({ days: 7 });
  });

  it('become the rates once that is agreed to', async () => {
    const onRequest = vi.fn();
    renderPanel([ratesMock(), walletCardMock(), observedRatesMock(), applyObservedMock(undefined, { onRequest })]);
    await screen.findByTestId('whatsapp-rates');
    press('Read the bills');
    await screen.findByTestId('table-row');
    press('Apply these rates');
    const dialog = await screen.findByRole('dialog', { name: 'Set the rates to what AiSensy billed?' });
    expect(dialog).toHaveTextContent('Marketing becomes ₹0.7846 a message.');
    expect(dialog).toHaveTextContent('The fee on top becomes 0, because the bills already hold it.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply these rates' }));
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Rates set from AiSensy’s bills.'));
    expect(onRequest).toHaveBeenCalledWith({ days: 30 });
    expect(await rate('Marketing, per message')).toHaveValue(0.7846);
    expect(screen.getByText('Read from AiSensy’s bills, 28 Nov 2026 · 10:00.')).toBeInTheDocument();
  });

  it('change nothing when the answer is no', async () => {
    const onRequest = vi.fn();
    renderPanel([ratesMock(), walletCardMock(), observedRatesMock(), applyObservedMock(undefined, { onRequest })]);
    await screen.findByTestId('whatsapp-rates');
    press('Read the bills');
    await screen.findByTestId('table-row');
    press('Apply these rates');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Go back' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(onRequest).not.toHaveBeenCalled();
  });

  it('say why they could not become the rates', async () => {
    renderPanel([ratesMock(), walletCardMock(), observedRatesMock(), applyObservedMock(undefined, { failWith: 'AiSensy has no bills for that time' })]);
    await screen.findByTestId('whatsapp-rates');
    press('Read the bills');
    await screen.findByTestId('table-row');
    press('Apply these rates');
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Apply these rates' }));
    expect(await screen.findByText('AiSensy has no bills for that time')).toBeInTheDocument();
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('say when there are none, and offer nothing to apply', async () => {
    renderPanel([ratesMock(), walletCardMock(), observedRatesMock([])]);
    await screen.findByTestId('whatsapp-rates');
    press('Read the bills');
    expect(await screen.findByTestId('table-empty')).toHaveTextContent('AiSensy billed nothing in this time.');
    expect(screen.queryByRole('button', { name: 'Apply these rates' })).not.toBeInTheDocument();
  });

  it('say when they could not be read', async () => {
    renderPanel([ratesMock(), walletCardMock(), observedRatesMock([], { failWith: 'Add the AiSensy Project ID' })]);
    await screen.findByTestId('whatsapp-rates');
    press('Read the bills');
    expect(await screen.findByText('Add the AiSensy Project ID')).toBeInTheDocument();
    expect(screen.queryByTestId('table-row')).not.toBeInTheDocument();
    await settled();
  });
});
