import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { renderCampaigns } from '../campaign-testkit';
import { ADDRESS_CONSENT, RECORD_ADDRESS_CONSENT, type AddressConsent, type AddressConsentEntry } from '../../src/pages/campaigns/consent/queries';

const toasts = vi.hoisted(() => ({ notifyError: vi.fn(), notifySuccess: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({ ...(await importOriginal<typeof import('@duncit/dialogs')>()), ...toasts }));

import ConsentPage from '../../src/pages/campaigns/consent/ConsentPage';

const entry = (over: Partial<AddressConsentEntry> = {}) => ({
  __typename: 'AddressConsentEntry',
  agreed: true,
  trigger: 'TEAM_RECORDED',
  source: 'PORTAL',
  wording: '',
  proof_source: 'EVENT' as const,
  proof: 'Signed the sheet at the desk',
  recorded_by_name: 'Ravi Kumar',
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});
const consent = (over: Partial<AddressConsent> = {}) => ({
  __typename: 'AddressConsent',
  channel: 'EMAIL' as const,
  address: 'asha@x.com',
  agreed: false,
  opted_out: false,
  do_not_campaign: false,
  history: [],
  ...over,
});

const asked = { channel: 'EMAIL', address: 'asha@x.com' };
const lookup = (answer: ReturnType<typeof consent>): MockedResponse => ({
  request: { query: ADDRESS_CONSENT, variables: asked },
  result: { data: { addressConsent: answer } },
});
const input = { ...asked, agreed: true, proof_source: 'EVENT', proof: 'Signed the sheet at the desk' };
const saved = consent({ agreed: true, history: [entry()] });

const open = (mocks: MockedResponse[]) => renderCampaigns(<ConsentPage />, { mocks, entry: '/campaigns/consent' });
const lookUp = async (address = 'Asha@X.com') => {
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: address } });
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
};
const choose = async (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
  fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: option }));
};
const answerAndSave = async () => {
  await choose('Their answer', 'Yes, send them marketing');
  await choose('Where they said it', 'At an event');
  fireEvent.change(screen.getByLabelText('What shows it'), { target: { value: 'Signed the sheet at the desk' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save the answer' }));
};

beforeEach(() => vi.clearAllMocks());

describe('the consent page', () => {
  it('says there is no yes for somebody with nothing on record', async () => {
    open([lookup(consent())]);
    expect(screen.queryByTestId('consent-status')).not.toBeInTheDocument();
    await lookUp();
    const status = await screen.findByTestId('consent-status');
    expect(status).toHaveTextContent('asha@x.com');
    expect(status).toHaveTextContent('No yes on record');
    expect(status).toHaveTextContent('Nothing has been recorded for this one yet.');
  });

  it('refuses an address that is not one, and asks nothing', async () => {
    open([]);
    await lookUp('asha');
    expect(await screen.findByText('Enter an email address')).toBeInTheDocument();
    expect(screen.queryByTestId('consent-status')).not.toBeInTheDocument();
  });

  it('records a yes with its proof and shows it on the record', async () => {
    open([
      lookup(consent()),
      { request: { query: RECORD_ADDRESS_CONSENT, variables: { input } }, result: { data: { recordAddressConsent: saved } } },
      lookup(saved),
    ]);
    await lookUp();
    await screen.findByTestId('consent-status');
    await answerAndSave();
    await waitFor(() => expect(toasts.notifySuccess).toHaveBeenCalledWith('Answer saved'));
    const history = await screen.findByRole('list', { name: 'History' });
    expect(history).toHaveTextContent('Yes · Recorded by the team');
    expect(history).toHaveTextContent('At an event · Signed the sheet at the desk · Recorded by Ravi Kumar');
    expect(screen.getByTestId('consent-status')).toHaveTextContent('Said yes to marketing');
    await waitFor(() => expect(screen.getByLabelText('What shows it')).toHaveValue(''));
  });

  it('keeps what was typed and says why when the answer is refused', async () => {
    open([lookup(consent()), { request: { query: RECORD_ADDRESS_CONSENT, variables: { input } }, error: new Error('Not allowed for you') }]);
    await lookUp();
    await screen.findByTestId('consent-status');
    await answerAndSave();
    expect(await screen.findByText(/Not allowed for you/)).toBeInTheDocument();
    expect(screen.getByLabelText('What shows it')).toHaveValue('Signed the sheet at the desk');
    expect(toasts.notifySuccess).not.toHaveBeenCalled();
  });

  it('offers no yes for somebody who asked to stop, and shows how they said it', async () => {
    const stopped = consent({
      opted_out: true,
      do_not_campaign: true,
      history: [
        entry({ agreed: false, trigger: 'UNSUBSCRIBE_LINK', proof_source: null, proof: '', recorded_by_name: '' }),
        entry({ trigger: 'SETTINGS', proof_source: null, proof: '', wording: 'Send me offers', recorded_by_name: '', created_at: '2026-11-01T10:00:00.000Z' }),
        entry({ trigger: '', proof_source: null, proof: '', recorded_by_name: '', created_at: '2026-10-01T10:00:00.000Z' }),
      ],
    });
    open([lookup(stopped)]);
    await lookUp();
    const status = await screen.findByTestId('consent-status');
    expect(status).toHaveTextContent('Asked not to get marketing');
    expect(status).toHaveTextContent('Flagged in the CRM');
    expect(status).toHaveTextContent('No · Unsubscribe link');
    expect(status).toHaveTextContent('In their settings');
    expect(status).toHaveTextContent('Send me offers');
    expect(status).toHaveTextContent('Not recorded');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Their answer' }));
    expect(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Yes, send them marketing' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('says so when the record cannot be read', async () => {
    open([{ request: { query: ADDRESS_CONSENT, variables: asked }, error: new Error('Server is away') }]);
    await lookUp();
    expect(await screen.findByText(/Server is away/)).toBeInTheDocument();
  });

  it('takes a WhatsApp number and links to where a QR code is made', async () => {
    open([
      {
        request: { query: ADDRESS_CONSENT, variables: { channel: 'WHATSAPP', address: '919876500001' } },
        result: { data: { addressConsent: consent({ channel: 'WHATSAPP' as never, address: '919876500001' }) } },
      },
    ]);
    await choose('Channel', 'WhatsApp');
    fireEvent.change(screen.getByLabelText('WhatsApp number, with country code'), { target: { value: '+91 98765 00001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByTestId('consent-status')).toHaveTextContent('919876500001');
    expect(screen.getByRole('link', { name: 'Open external links' })).toHaveAttribute('href', '/external-links');
  });
});
