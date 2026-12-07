import { act, fireEvent, screen } from '@testing-library/react-native';

import type { Lead } from '@/features/leads/useLead';
import { CrmAppLeadVerificationsDocument } from '@/graphql/leadVerification';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { leadPaneFor, leadTabLabel, leadTabsFor } from '../lead/leadTabs';
import { LeadVerificationTab } from '../lead/tabs/LeadVerificationTab';
import type { LeadKind } from '@/features/leads/leadKinds';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

/** Lead › Verification: the matched Duncit account's verifications, read-only, as the CRM portal's tab shows them. */

const request = gqlRequest as jest.Mock;
const LEAD: Lead = {
  id: 'h1',
  name: 'Run Club',
  city: 'Pune',
  lead_status: 'New',
  priority: 'Medium',
  assigned_to: null,
  next_follow_up_date: null,
  contacts: [],
  activity_log: [],
};

const row = (type: string, over: Record<string, unknown> = {}) => ({
  type,
  status: 'PENDING',
  reject_reason: null,
  contact_number: null,
  aadhaar_last4: null,
  pan_number: null,
  bank: null,
  vendor_check: null,
  ...over,
});

const answer = (result: Record<string, unknown>) =>
  request.mockResolvedValue({ crmLeadVerifications: result });

const renderTab = (kind: LeadKind = 'HOST_LEAD', id = 'h1') =>
  renderWithTheme(<LeadVerificationTab kind={kind} id={id} lead={LEAD} onChanged={jest.fn()} />);

beforeEach(() => {
  jest.clearAllMocks();
});

describe('LeadVerificationTab', () => {
  it('asks for the lead’s own account by its kind and id', async () => {
    answer({ user_id: null, full_name: null, verifications: [] });
    renderTab('CREATOR_LEAD', 'c-9');
    await screen.findByTestId('lead-verification-no-account');
    expect(request).toHaveBeenCalledWith(CrmAppLeadVerificationsDocument, {
      entity_type: 'CREATOR_LEAD',
      lead_id: 'c-9',
    });
  });

  it('shows each row with its status, the vendor’s finding and the masked number on file', async () => {
    answer({
      user_id: 'u-1',
      full_name: 'Asha Rao',
      verifications: [
        row('PAN', {
          pan_number: '••••••234F',
          vendor_check: { state: 'MISMATCH', registered_name: 'A RAO' },
        }),
        row('AADHAAR', { status: 'APPROVED', aadhaar_last4: '5246' }),
        row('BANK_ACCOUNT', {
          status: 'REJECTED',
          reject_reason: 'Name does not match',
          bank: {
            payout_method: 'UPI',
            account_holder_name: 'Asha Rao',
            account_number: null,
            ifsc_code: null,
            upi_id: 'asha@okaxis',
          },
        }),
        row('EMAIL', { status: 'VERIFIED_BY_APP' }),
      ],
    });
    renderTab();
    expect(await screen.findByText('Duncit account: Asha Rao')).toBeOnTheScreen();
    expect(screen.getByTestId('verification-status-PAN')).toHaveTextContent('Under review');
    expect(screen.getByTestId('lead-verification-PAN-on-file')).toHaveTextContent(
      'PAN on file: ••••••234F',
    );
    expect(screen.getByTestId('verification-PAN-vendor-note')).toHaveTextContent(
      'The official record has a different name. Our team will review it.',
    );
    expect(screen.getByTestId('verification-PAN-record-name')).toHaveTextContent(
      'Name on record: A RAO',
    );
    // A verified row starts closed, as the portal's accordion does: open it to read it.
    expect(screen.getByTestId('verification-AADHAAR-toggle')).toHaveProp('aria-expanded', false);
    expect(screen.queryByTestId('lead-verification-AADHAAR-on-file')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-AADHAAR-toggle'));
    });
    expect(screen.getByTestId('lead-verification-AADHAAR-on-file')).toHaveTextContent(
      'Aadhaar on file: XXXX XXXX 5246',
    );
    expect(screen.queryByTestId('verification-AADHAAR-vendor-note')).toBeNull();
    expect(screen.getByTestId('verification-BANK_ACCOUNT-reject-reason')).toHaveTextContent(
      'Name does not match',
    );
    expect(screen.getByTestId('lead-verification-BANK_ACCOUNT-on-file')).toHaveTextContent(
      'Account on file: UPI · asha@okaxis',
    );
    expect(screen.queryByTestId('lead-verification-EMAIL-on-file')).toBeNull();
  });

  it('shows the phone and WhatsApp numbers on file, open while they still need a code', async () => {
    answer({
      user_id: 'u-3',
      full_name: 'Ravi',
      verifications: [
        row('PHONE', { status: 'NOT_SUBMITTED', contact_number: '+91 ******5678' }),
        row('WHATSAPP', { status: 'VERIFIED_BY_APP', contact_number: '+91 ******9898' }),
        row('EMAIL', { status: 'NOT_SUBMITTED' }),
      ],
    });
    renderTab();
    expect(await screen.findByTestId('lead-verification-PHONE-on-file')).toHaveTextContent(
      'Number on file: +91 ******5678',
    );
    expect(screen.getByLabelText('Phone number, Not Verified')).toHaveProp('aria-expanded', true);
    expect(screen.queryByTestId('lead-verification-WHATSAPP-on-file')).toBeNull();
    // An open row with nothing on file shows just its header and an empty body.
    expect(screen.getByTestId('verification-EMAIL-body')).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-verification-EMAIL-on-file')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-WHATSAPP-toggle'));
    });
    expect(screen.getByTestId('lead-verification-WHATSAPP-on-file')).toHaveTextContent(
      'Number on file: +91 ******9898',
    );
    await act(async () => {
      fireEvent.press(screen.getByTestId('verification-PHONE-toggle'));
    });
    expect(screen.queryByTestId('lead-verification-PHONE-on-file')).toBeNull();
  });

  it('names an account with no name yet, and says when it has no verifications', async () => {
    answer({ user_id: 'u-2', full_name: null, verifications: [] });
    renderTab('VENUE_LEAD', 'v-1');
    expect(await screen.findByText('Duncit account: no name yet')).toBeOnTheScreen();
    expect(screen.getByText('This account has no verifications yet.')).toBeOnTheScreen();
  });

  it('says plainly when no Duncit account matches the lead', async () => {
    answer({ user_id: null, full_name: null, verifications: [] });
    renderTab();
    expect(await screen.findByTestId('lead-verification-no-account')).toHaveTextContent(
      'No Duncit account matches this lead’s phone or email yet, so there is nothing verified.',
    );
    expect(screen.queryByTestId('lead-verification-list')).toBeNull();
  });

  it('words a failed read with the local copy and offers a retry', async () => {
    request.mockRejectedValue(new Error(''));
    renderTab();
    expect(await screen.findByText('Could not load the verifications.')).toBeOnTheScreen();
  });
});

describe('the Verification tab on every lead page', () => {
  const kinds: LeadKind[] = [
    'VENUE_LEAD',
    'HOST_LEAD',
    'ECOMM_LEAD',
    'CREATOR_LEAD',
    'COMMUNITY_LEAD',
  ];

  it.each(kinds)('sits right after Logos & Images on a %s, as in the portal', (kind) => {
    const tabs = leadTabsFor(kind);
    expect(tabs.indexOf('verification')).toBe(tabs.indexOf('media') + 1);
    expect(leadPaneFor(kind, 'verification')).toBe(LeadVerificationTab);
  });

  it('is labelled as the portal labels it', () => {
    expect(leadTabLabel('verification', (key) => key, LEAD)).toBe('crm.verification.tabLabel');
  });
});
