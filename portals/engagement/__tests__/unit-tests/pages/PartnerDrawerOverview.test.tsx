/**
 * The partner drawer's Overview: who the partner is and how to reach them, a
 * recorded call or a logged one (each saying how it went), and what it shows
 * when a partner has no phone, no account or is a brand or a club admin.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import type { EngagementPartner } from '@duncit/gql-types';
import PartnerDrawer from '../../../src/pages/partners/PartnerDrawer';
import { ENGAGEMENT_PARTNER, LOG_ENGAGEMENT_CALL, START_ENGAGEMENT_CALL } from '../../../src/lib/queries';
import { partner, renderAt } from '../../fixtures';

const { notifySuccess, notifyError } = vi.hoisted(() => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }));
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifySuccess,
  notifyError,
}));

const partnerMock = (row: EngagementPartner): MockedResponse => ({
  request: { query: ENGAGEMENT_PARTNER, variables: { id: row.id } },
  result: { data: { engagementPartner: row } },
  maxUsageCount: 5,
});

const onChanged = vi.fn();
const onClose = vi.fn();
const open = async (row: EngagementPartner, more: MockedResponse[] = []) => {
  renderAt(<PartnerDrawer partnerId={row.id} onClose={onClose} onChanged={onChanged} />, { mocks: [partnerMock(row), ...more] });
  return screen.findByTestId('partner-overview');
};

beforeEach(() => {
  notifySuccess.mockClear();
  notifyError.mockClear();
  onChanged.mockClear();
  onClose.mockClear();
});

describe('PartnerDrawer overview', () => {
  it('names the partner, shows how to reach them and their pod numbers', async () => {
    const overview = within(await open(partner()));
    expect(screen.getByRole('heading', { name: 'Asha Rao' })).toBeInTheDocument();
    expect(screen.getByText('Host · H-001 · Lucknow')).toBeInTheDocument();
    expect(overview.getByTestId('partner-call')).toHaveAttribute('href', 'tel:+919800000001');
    expect(overview.getByTestId('partner-call')).toHaveTextContent('Call +919800000001');
    expect(overview.getByText('asha@example.com')).toBeInTheDocument();
    expect(overview.getByText('12 · held 9 · upcoming 2')).toBeInTheDocument();
    expect(overview.getByText('1 app errors in 30 days · 1 open tickets')).toBeInTheDocument();
    expect(overview.getByText('0 calls')).toBeInTheDocument();
    expect(overview.getByText('Active')).toBeInTheDocument();
    // No next pod and never called: both read "Never".
    expect(overview.getAllByText('Never')).toHaveLength(2);
    expect(overview.queryByText('Clubs run')).not.toBeInTheDocument();
    expect(overview.queryByTestId('partner-no-account')).not.toBeInTheDocument();
  });

  it('starts a recorded call and tells the desk their phone rings first', async () => {
    await open(partner(), [
      { request: { query: START_ENGAGEMENT_CALL, variables: { partner_id: 'p1' } }, result: { data: { startEngagementCall: { __typename: 'UserContactAction', id: 'c1' } } } },
    ]);
    fireEvent.click(screen.getByTestId('partner-recorded-call'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Calling. Your phone rings first.'));
    expect(onChanged).toHaveBeenCalled();
  });

  it('says so when a recorded call cannot start', async () => {
    await open(partner(), [{ request: { query: START_ENGAGEMENT_CALL, variables: { partner_id: 'p1' } }, result: { errors: [{ message: 'no line' }] } }]);
    fireEvent.click(screen.getByTestId('partner-recorded-call'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('The call could not start. Please try again.'));
    expect(onChanged).not.toHaveBeenCalled();
  });

  it('logs a call with how it went, and asks for the outcome first', async () => {
    const logged: MockedResponse = {
      request: { query: LOG_ENGAGEMENT_CALL, variables: { input: { partner_id: 'p1', outcome: 'NO_ANSWER', minutes: 0, notes: 'Try Friday' } } },
      result: { data: { logEngagementCall: { __typename: 'UserContactAction', id: 'c2' } } },
    };
    await open(partner(), [logged]);
    fireEvent.click(screen.getByTestId('partner-log-call'));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText('Log a call with Asha Rao')).toBeInTheDocument();
    fireEvent.click(dialog.getByTestId('call-log-save'));
    expect(await dialog.findByText('Pick how the call went')).toBeInTheDocument();

    fireEvent.mouseDown(dialog.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'No answer' }));
    fireEvent.change(dialog.getByTestId('call-log-notes'), { target: { value: ' Try Friday ' } });
    fireEvent.click(dialog.getByTestId('call-log-save'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Call saved'));
    expect(onChanged).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText('Log a call with Asha Rao')).not.toBeInTheDocument());
  });

  it('keeps the call form open and says so when saving fails, and cancels', async () => {
    await open(partner(), [
      { request: { query: LOG_ENGAGEMENT_CALL, variables: { input: { partner_id: 'p1', outcome: 'BUSY', minutes: 2, notes: '' } } }, result: { errors: [{ message: 'no' }] } },
    ]);
    fireEvent.click(screen.getByTestId('partner-log-call'));
    const dialog = within(await screen.findByRole('dialog'));
    fireEvent.mouseDown(dialog.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'Busy' }));
    fireEvent.change(dialog.getByTestId('call-log-minutes'), { target: { value: '2' } });
    fireEvent.click(dialog.getByTestId('call-log-save'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('The call could not be saved. Please try again.'));
    expect(screen.getByText('Log a call with Asha Rao')).toBeInTheDocument();
    fireEvent.click(dialog.getByTestId('call-log-cancel'));
    await waitFor(() => expect(screen.queryByText('Log a call with Asha Rao')).not.toBeInTheDocument());
  });

  it('offers no calls without a phone or an account, and says why', async () => {
    const overview = within(
      await open(partner({ phone: '', user_id: null, email: '', city: '', ref_no: '', is_active: false, onboarded_at: null, platforms: [] }))
    );
    expect(screen.getByText('Host · None · None')).toBeInTheDocument();
    expect(overview.getByTestId('partner-no-phone')).toHaveTextContent('No phone number on file');
    expect(overview.getByTestId('partner-no-account')).toHaveTextContent('No Duncit account is linked, so calls cannot be logged.');
    expect(overview.queryByTestId('partner-call')).not.toBeInTheDocument();
    expect(overview.queryByTestId('partner-recorded-call')).not.toBeInTheDocument();
    expect(overview.queryByTestId('partner-log-call')).not.toBeInTheDocument();
    expect(overview.getAllByText('None')).toHaveLength(3);
    expect(overview.getByText('Paused')).toBeInTheDocument();
  });

  it('offers a logged call but no recorded one when the account has no phone', async () => {
    const overview = within(await open(partner({ phone: '' })));
    expect(overview.getByTestId('partner-log-call')).toBeInTheDocument();
    expect(overview.queryByTestId('partner-recorded-call')).not.toBeInTheDocument();
  });

  it('shows a Partner Brand its sales instead of pods, under a Sales tab', async () => {
    const overview = within(
      await open(partner({ kind: 'BRAND', units_sold: 52, orders_count: 3, revenue: 1500, last_sale_at: '2026-12-18T10:00:00.000Z' }))
    );
    expect(overview.getByText('52 units in 3 orders · ₹1,500')).toBeInTheDocument();
    expect(overview.queryByText(/^Pods:/)).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Sales' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Pods' })).not.toBeInTheDocument();
  });

  it('shows a club admin how many clubs they run', async () => {
    const overview = within(await open(partner({ kind: 'CLUB_ADMIN', clubs_count: 2 })));
    expect(overview.getByText('Clubs run').parentElement).toHaveTextContent('2');
    expect(screen.getByText('Club admin · H-001 · Lucknow')).toBeInTheDocument();
  });
});

describe('PartnerDrawer', () => {
  it('stays shut and asks for nothing with no partner open', () => {
    renderAt(<PartnerDrawer partnerId={null} onClose={onClose} onChanged={onChanged} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('presentation')).not.toBeInTheDocument();
  });

  it('says so when the partner cannot load', async () => {
    renderAt(<PartnerDrawer partnerId="gone" onClose={onClose} onChanged={onChanged} />, {
      mocks: [{ request: { query: ENGAGEMENT_PARTNER, variables: { id: 'gone' } }, result: { errors: [{ message: 'Partner not found. Refresh the list and try again.' }] } }],
    });
    expect(await screen.findByTestId('query-guard-error')).toHaveTextContent('Partner not found. Refresh the list and try again.');
  });
});
