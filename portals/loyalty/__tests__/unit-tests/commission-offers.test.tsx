/**
 * Loyalty > Commission Offers — the campaigns list, one campaign's page (draft,
 * publish, members, pods), the pods that used an offer and the dashboard.
 */
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configure, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { OfferDashboardPage, OfferPage, OfferPodsPage, OffersPage } from '../../src/pages/commission-offers';
import {
  ADD_COMMISSION_OFFER_MEMBERS,
  COMMISSION_OFFER,
  COMMISSION_OFFER_GROUPS,
  CREATE_COMMISSION_OFFER,
  DELETE_COMMISSION_OFFER,
  REMOVE_COMMISSION_OFFER_MEMBER,
  RESEND_COMMISSION_OFFER_MESSAGES,
  SET_COMMISSION_OFFER_STATUS,
  UPDATE_COMMISSION_OFFER,
} from '../../src/pages/commission-offers/queries';
import { toOfferInput, toOfferValues } from '../../src/pages/commission-offers/offer-form/offer.types';
import { notifyError, notifySuccess } from './mocks/dialogs';
import { resetTableControls, tableControls } from './mocks/table';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { renderWithProviders } from '../testkit';
import { dashboardLayoutMock } from '../mocks/dashboard-layout.mock';
import {
  makeMember,
  makeOffer,
  makeStats,
  makeUsage,
  offerCurrencyMock,
  offerGroupsMock,
  offerMissingMock,
  offerMock,
  offerStatsMock,
  writeMock,
} from '../mocks/commission-offer.mock';

/** What a slice's tooltip is drawn with. */
interface DoughnutOptions {
  plugins: { tooltip: { callbacks: { label: (item: { label: string; raw: number }) => string } } };
}

/** What a confirmation answers — declined where a test says so. */
const confirmAnswer = vi.hoisted(() => ({ value: true }));
vi.mock('@duncit/dialogs', async (orig) => ({
  ...(await orig<object>()),
  useConfirm: () => async () => confirmAnswer.value,
}));
/** How long a campaign's page takes to render once it has asked for the campaign: past React's 5 ms slice on a slow device. */
const device = vi.hoisted(() => ({ renderMs: 0 }));
vi.mock('../../src/components/detail/DetailPageState', async (orig) => {
  const actual = await orig<typeof import('../../src/components/detail/DetailPageState')>();
  return {
    ...actual,
    default: (props: ComponentProps<typeof actual.default>) => {
      const until = performance.now() + device.renderMs;
      while (performance.now() < until);
      return <actual.default {...props} />;
    },
  };
});
vi.mock('react-chartjs-2', () => ({
  Bar: ({ data }: { data: { datasets: { label: string; data: number[] }[] } }) => (
    <div>
      {data.datasets.map((set) => (
        <span key={set.label} data-testid={`bar-${set.label}`}>
          {set.data.join(',')}
        </span>
      ))}
    </div>
  ),
  Doughnut: ({ data, options }: { data: { labels: string[]; datasets: { data: number[] }[] }; options: DoughnutOptions }) => (
    <div>
      <span data-testid="doughnut">{data.labels.map((label, i) => `${label}=${data.datasets[0].data[i]}`).join(' ')}</span>
      <span data-testid="doughnut-tip">{options.plugins.tooltip.callbacks.label({ label: data.labels[0], raw: data.datasets[0].data[0] })}</span>
    </div>
  ),
}));

// Under coverage a page with three tables renders slowly.
configure({ asyncUtilTimeout: 5000 });

const SAVE_ERROR = 'This could not be saved. Please try again.';
const GROUPS_ERROR = 'The groups could not be loaded. Close this and try again.';
const RETRY = 'Try again';

const asWriter = () => {
  userContextControls.user = { roles: ['LOYALTY_MANAGER'] };
};

beforeEach(() => {
  resetTableControls();
  resetUserContext();
  confirmAnswer.value = true;
  device.renderMs = 0;
  vi.mocked(notifySuccess).mockClear();
  vi.mocked(notifyError).mockClear();
});

const cells = (field: string) => screen.getAllByTestId(`cell-${field}`).map((cell) => cell.textContent);
/** A write disables the buttons until it has finished, after the page already shows its result: click once it has. */
const clickWhenReady = async (testId: string) => {
  await waitFor(() => expect(screen.getByTestId(testId)).toBeEnabled());
  fireEvent.click(screen.getByTestId(testId));
};
const tile = (label: string) => screen.getAllByTestId('stat-card').find((card) => within(card).queryByText(label)) as HTMLElement;

describe('OffersPage', () => {
  it('lists campaigns with what they give, who used them and what they cost', async () => {
    asWriter();
    tableControls.rowsByKey = {
      commissionOffersTable: [makeOffer(), makeOffer({ id: 'off-2', name: 'Half off', discount_pct: 50, status: 'ACTIVE', state: 'RUNNING' })],
    };
    renderWithProviders(<OffersPage />, {
      mocks: [offerCurrencyMock()],
      path: '/',
      entry: '/',
      extra: <Route path="/commission-offers/:id" element={<div data-testid="opened">opened</div>} />,
    });
    expect(await screen.findByRole('heading', { name: 'Commission offers' })).toBeInTheDocument();
    await waitFor(() => expect(cells('name')).toEqual(['Diwali zero commission', 'Half off']));
    expect(cells('discount_pct')).toEqual(['No commission', '50% off']);
    expect(cells('status')).toEqual(['Draft', 'Running']);
    expect(cells('members_count')).toEqual(['1 of 2', '1 of 2']);
    expect(cells('waived_total')[0]).toBe('₹1,250.50');
    expect(screen.getByText('New offer').closest('a')).toHaveAttribute('href', '/commission-offers/new');
    fireEvent.click(screen.getAllByTestId('row-open')[0]);
    expect(await screen.findByTestId('opened')).toBeInTheDocument();
  });

  it('offers no new campaign to a read-only seat', async () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    renderWithProviders(<OffersPage />, { mocks: [offerCurrencyMock()], path: '/', entry: '/' });
    expect(await screen.findByText('No commission offer yet.')).toBeInTheDocument();
    expect(screen.queryByText('New offer')).toBeNull();
  });
});

// Each of these runs several writes, one after the other.
describe('OfferPage', { timeout: 20_000 }, () => {
  const page = (id: string, mocks: unknown[]) =>
    renderWithProviders(<OfferPage />, {
      mocks: [offerCurrencyMock(), offerStatsMock({ offer_id: id, months: 12 }), ...mocks] as never,
      path: '/commission-offers/:id',
      entry: `/commission-offers/${id}`,
      extra: <Route path="/commission-offers/all" element={<div data-testid="offers-list">list</div>} />,
    });
  const typeName = (value: string) =>
    fireEvent.change(screen.getByTestId('offer-name').querySelector('input') as HTMLInputElement, { target: { value } });

  it.each([
    ['', 0],
    [' on a slow device too', 10],
  ])('creates a draft and opens it%s', async (_where, renderMs) => {
    asWriter();
    device.renderMs = renderMs;
    const created = makeOffer({ id: 'off-9', name: 'New one' });
    const read = vi.fn(() => ({ data: { commissionOffer: created } }));
    page('new', [
      {
        request: { query: CREATE_COMMISSION_OFFER, variables: (vars: { input: { name: string } }) => vars.input.name === 'New one' },
        result: { data: { createCommissionOffer: created } },
      },
      { ...offerMock(created), result: read },
      offerStatsMock({ offer_id: 'off-9', months: 12 }),
    ]);
    expect(await screen.findByRole('heading', { name: 'New commission offer' })).toBeInTheDocument();
    typeName('New one');
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2030-12-01T06:00:00.000Z' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2030-12-20T06:00:00.000Z' } });
    fireEvent.click(screen.getByTestId('offer-save'));
    expect(await screen.findByRole('heading', { name: 'New one' })).toBeInTheDocument();
    expect(notifySuccess).toHaveBeenCalledWith('Draft saved. Add hosts and venues, then publish it.');
    // The page it was written on is not turned into it, which read it again and again and never opened it.
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('saves changes, and shows why the server refused', async () => {
    asWriter();
    const offer = makeOffer();
    const base = toOfferInput(toOfferValues(offer), offer);
    page('off-1', [
      offerMock(offer),
      writeMock(UPDATE_COMMISSION_OFFER, { id: 'off-1', input: { ...base, name: 'Renamed' } }, { updateCommissionOffer: { ...offer, name: 'Renamed' } }),
      writeMock(UPDATE_COMMISSION_OFFER, { id: 'off-1', input: { ...base, name: 'Taken' } }, {}, 'That name is taken'),
    ]);
    expect(await screen.findByRole('heading', { name: 'Diwali zero commission' })).toBeInTheDocument();
    typeName('Renamed');
    await clickWhenReady('offer-save');
    // The saved name is the page's title: the form has been reset to it.
    expect(await screen.findByRole('heading', { name: 'Renamed' })).toBeInTheDocument();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Offer saved'));
    await waitFor(() => expect(screen.getByTestId('offer-save')).toBeEnabled());
    typeName('Taken');
    await clickWhenReady('offer-save');
    expect(await screen.findByText('That name is taken')).toBeInTheDocument();
  });

  it('publishes only once confirmed, then pauses, resumes and ends', async () => {
    asWriter();
    const at = (status: 'ACTIVE' | 'PAUSED' | 'ENDED', state: 'RUNNING' | 'PAUSED' | 'ENDED') => ({
      setCommissionOfferStatus: makeOffer({ status, state }),
    });
    page('off-1', [
      offerMock(),
      writeMock(SET_COMMISSION_OFFER_STATUS, { id: 'off-1', status: 'ACTIVE' }, at('ACTIVE', 'RUNNING')),
      writeMock(SET_COMMISSION_OFFER_STATUS, { id: 'off-1', status: 'PAUSED' }, at('PAUSED', 'PAUSED')),
      writeMock(SET_COMMISSION_OFFER_STATUS, { id: 'off-1', status: 'ACTIVE' }, at('ACTIVE', 'RUNNING')),
      writeMock(SET_COMMISSION_OFFER_STATUS, { id: 'off-1', status: 'ENDED' }, at('ENDED', 'ENDED')),
    ]);
    confirmAnswer.value = false;
    await clickWhenReady('offer-publish');
    await waitFor(() => expect(screen.getByText('Draft')).toBeInTheDocument());
    expect(notifySuccess).not.toHaveBeenCalled();
    confirmAnswer.value = true;
    await clickWhenReady('offer-publish');
    await clickWhenReady('offer-pause');
    await clickWhenReady('offer-resume');
    await clickWhenReady('offer-end');
    expect(await screen.findByText('Ended')).toBeInTheDocument();
    expect(screen.queryByTestId('offer-end')).toBeNull();
    await waitFor(() => expect(notifySuccess).toHaveBeenLastCalledWith('Offer ended'));
  });

  it('deletes a draft and goes back to the list; a refusal stays on the page', async () => {
    asWriter();
    page('off-1', [
      offerMock(),
      writeMock(DELETE_COMMISSION_OFFER, { id: 'off-1' }, {}, 'Only a draft can be deleted.'),
      writeMock(DELETE_COMMISSION_OFFER, { id: 'off-1' }, { deleteCommissionOffer: true }),
    ]);
    await clickWhenReady('offer-delete');
    expect(await screen.findByText('Only a draft can be deleted.')).toBeInTheDocument();
    await clickWhenReady('offer-delete');
    expect(await screen.findByTestId('offers-list')).toBeInTheDocument();
  });

  it('adds members and says how many were new; a refusal stays in the dialog', async () => {
    asWriter();
    const input = { groups: ['ALL_HOSTS'], audience_list_ids: [], host_user_ids: [], venue_ids: [] };
    const added = { addCommissionOfferMembers: { __typename: 'CommissionOfferAddResult', matched: 12, added: 10, offer: makeOffer({ members_count: 12 }) } };
    page('off-1', [
      offerMock(),
      offerGroupsMock(),
      writeMock(ADD_COMMISSION_OFFER_MEMBERS, { id: 'off-1', input }, {}, 'This offer has ended. Nobody can be added to it.'),
      writeMock(ADD_COMMISSION_OFFER_MEMBERS, { id: 'off-1', input }, added),
    ]);
    fireEvent.click(await screen.findByTestId('offer-add-members'));
    fireEvent.click(await screen.findByLabelText('All hosts (12)'));
    await clickWhenReady('add-members-confirm');
    expect(await screen.findByText('This offer has ended. Nobody can be added to it.')).toBeInTheDocument();
    await clickWhenReady('add-members-confirm');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('10 added, out of 12 matched'));
    await waitFor(() => expect(screen.queryByTestId('add-members-form')).toBeNull());
    await clickWhenReady('offer-add-members');
    fireEvent.click(within(await screen.findByTestId('add-members-form')).getByText('Cancel'));
    await waitFor(() => expect(screen.queryByTestId('add-members-form')).toBeNull());
  });

  it('shows members, sends again what failed, and removes one after asking', async () => {
    asWriter();
    tableControls.rowsByKey = {
      commissionOfferMembersTable: [
        makeMember(),
        makeMember({ id: 'mem-2', kind: 'VENUE', venue_id: 'v1', venue_name: 'Arena', name: 'Owner', whatsapp_state: 'SENT', message_error: '' }),
        makeMember({ id: 'mem-3', name: 'Gone', status: 'REMOVED' }),
      ],
    };
    page('off-1', [
      offerMock(makeOffer({ status: 'ACTIVE', state: 'RUNNING' })),
      writeMock(RESEND_COMMISSION_OFFER_MESSAGES, { member_id: 'mem-1' }, { resendCommissionOfferMessages: true }),
      writeMock(REMOVE_COMMISSION_OFFER_MEMBER, { member_id: 'mem-2' }, { removeCommissionOfferMember: true }),
      writeMock(REMOVE_COMMISSION_OFFER_MEMBER, { member_id: 'mem-1' }, {}, 'Member not found'),
    ]);
    await waitFor(() => expect(cells('kind')).toEqual(['Host', 'Venue · Arena', 'Host']));
    expect(cells('whatsapp_state')).toEqual(['Failed', 'Sent', 'Failed']);
    expect(cells('pods_used')[0]).toBe('1 of 5');
    expect(cells('message_error')).toEqual(['Campaign does not exist', '—', 'Campaign does not exist']);
    expect(screen.getAllByRole('button', { name: /again$/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Send the messages to Asha Host again' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Messages are on their way again'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Owner from this offer' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Removed from the offer'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove Asha Host from this offer' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Member not found'));
    confirmAnswer.value = false;
    fireEvent.click(screen.getByRole('button', { name: 'Remove Asha Host from this offer' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: 'Remove Gone from this offer' })).toBeNull();
  });

  it('shows a read-only seat everything and lets it change nothing', async () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    tableControls.rowsByKey = { commissionOfferMembersTable: [makeMember()], commissionOfferUsagesTable: [makeUsage()] };
    page('off-1', [offerMock(makeOffer({ status: 'ACTIVE', state: 'RUNNING' }))]);
    expect(await screen.findByText('Sunset Pod')).toBeInTheDocument();
    expect(screen.queryByTestId('offer-add-members')).toBeNull();
    expect(screen.queryByTestId('offer-end')).toBeNull();
    expect(screen.queryByTestId('offer-save')).toBeNull();
    expect(screen.queryByTestId('cell-actions')).toBeNull();
    // The campaign's own page has no campaign column.
    expect(screen.queryByTestId('cell-offer_name')).toBeNull();
  });

  it('deletes nothing when the question is answered no', async () => {
    asWriter();
    confirmAnswer.value = false;
    page('off-1', [offerMock()]);
    await clickWhenReady('offer-delete');
    await waitFor(() => expect(screen.getByTestId('offer-delete')).toBeEnabled());
    expect(screen.queryByTestId('offers-list')).toBeNull();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('keeps a running campaign running when ending it is declined', async () => {
    asWriter();
    confirmAnswer.value = false;
    page('off-1', [offerMock(makeOffer({ status: 'ACTIVE', state: 'RUNNING' }))]);
    await clickWhenReady('offer-end');
    await waitFor(() => expect(screen.getByTestId('offer-end')).toBeEnabled());
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('goes back to the list from a new offer that is not kept', async () => {
    asWriter();
    page('new', []);
    expect(await screen.findByRole('heading', { name: 'New commission offer' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByTestId('offers-list')).toBeInTheDocument();
  });

  it('stays on the form when the saved offer does not come back', async () => {
    asWriter();
    page('new', [
      {
        request: { query: CREATE_COMMISSION_OFFER, variables: (vars: { input: { name: string } }) => vars.input.name === 'Lost' },
        result: { data: null },
      },
    ]);
    expect(await screen.findByRole('heading', { name: 'New commission offer' })).toBeInTheDocument();
    typeName('Lost');
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2030-12-01T06:00:00.000Z' } });
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2030-12-20T06:00:00.000Z' } });
    fireEvent.click(screen.getByTestId('offer-save'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
    expect(screen.getByRole('heading', { name: 'New commission offer' })).toBeInTheDocument();
  });

  it('says a change was not saved when the connection drops, in the form and on a member', async () => {
    asWriter();
    const offer = makeOffer({ status: 'ACTIVE', state: 'RUNNING' });
    tableControls.rowsByKey = { commissionOfferMembersTable: [makeMember()] };
    const input = { ...toOfferInput(toOfferValues(offer), offer), name: 'Renamed' };
    page('off-1', [
      offerMock(offer),
      { request: { query: UPDATE_COMMISSION_OFFER, variables: { id: 'off-1', input } }, error: new Error('') },
      { request: { query: RESEND_COMMISSION_OFFER_MESSAGES, variables: { member_id: 'mem-1' } }, error: new Error('') },
    ]);
    expect(await screen.findByRole('heading', { name: 'Diwali zero commission' })).toBeInTheDocument();
    typeName('Renamed');
    await clickWhenReady('offer-save');
    expect(await screen.findByText(SAVE_ERROR)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send the messages to Asha Host again' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(SAVE_ERROR));
  });

  it('says the groups could not be read, and counts nobody when an add answers nothing', async () => {
    asWriter();
    const input = { groups: ['ALL_HOSTS'], audience_list_ids: [], host_user_ids: [], venue_ids: [] };
    page('off-1', [
      offerMock(),
      { request: { query: COMMISSION_OFFER_GROUPS }, error: new Error('down') },
      offerGroupsMock(),
      { request: { query: ADD_COMMISSION_OFFER_MEMBERS, variables: { id: 'off-1', input } }, result: { data: null } },
    ]);
    fireEvent.click(await screen.findByTestId('offer-add-members'));
    expect(await screen.findByText(GROUPS_ERROR)).toBeInTheDocument();
    fireEvent.click(within(screen.getByTestId('add-members-form')).getByText('Cancel'));
    await waitFor(() => expect(screen.queryByTestId('add-members-form')).toBeNull());
    await clickWhenReady('offer-add-members');
    fireEvent.click(await screen.findByLabelText('All hosts (12)'));
    await clickWhenReady('add-members-confirm');
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('0 added, out of 0 matched'));
  });

  it('reads the campaign again when the first read fails', async () => {
    asWriter();
    const failed = { request: { query: COMMISSION_OFFER, variables: { id: 'off-1' } }, error: new Error('down') };
    page('off-1', [failed, offerMock()]);
    fireEvent.click(await screen.findByRole('button', { name: RETRY }));
    expect(await screen.findByRole('heading', { name: 'Diwali zero commission' })).toBeInTheDocument();
  });

  it('has no campaign to show at an address without one', async () => {
    renderWithProviders(<OfferPage />, { mocks: [], path: '/commission-offers', entry: '/commission-offers' });
    expect(await screen.findByText('This record does not exist, or it was removed.')).toBeInTheDocument();
  });

  it('says so when the campaign is gone', async () => {
    renderWithProviders(<OfferPage />, {
      mocks: [offerMissingMock('gone')],
      path: '/commission-offers/:id',
      entry: '/commission-offers/gone',
    });
    expect(await screen.findByText('This record does not exist, or it was removed.')).toBeInTheDocument();
  });
});

describe('OfferPodsPage', () => {
  it('shows every pod’s offer, and money only once it settled', async () => {
    tableControls.rowsByKey = {
      commissionOfferUsagesTable: [
        makeUsage(),
        makeUsage({ id: 'use-2', kind: 'VENUE', venue_name: 'Arena', discount_pct: 40, status: 'RESERVED', settled_at: null, pod_title: '' }),
        makeUsage({ id: 'use-3', status: 'RELEASED', name: '', offer_name: '' }),
      ],
    };
    renderWithProviders(<OfferPodsPage />, { mocks: [offerCurrencyMock()], path: '/', entry: '/' });
    await waitFor(() => expect(cells('waived_duncit')).toEqual(['₹140.00', '—', '—']));
    expect(cells('kind')).toEqual(['Host · Asha Host', 'Venue · Arena', 'Host · u1']);
    expect(cells('status')).toEqual(['Settled', 'In progress', 'Given back']);
    expect(cells('discount_pct')).toEqual(['No commission', '40% off', 'No commission']);
    expect(cells('offer_name')).toEqual(['Diwali zero commission', 'Diwali zero commission', '—']);
    expect(cells('pod_title')[1]).toBe('—');
    expect(cells('host_receives')[0]).toBe('₹847.46');
  });
});

describe('OfferDashboardPage', () => {
  const layout = dashboardLayoutMock('loyalty.commissionOffers');

  it('shows what Duncit did not earn, who used it, who hosted free and where it came from', async () => {
    renderWithProviders(<OfferDashboardPage />, { mocks: [layout, offerCurrencyMock(), offerStatsMock({ offer_id: null, months: 12 })], path: '/', entry: '/' });
    expect(await screen.findByText(/1 running, 2 in all/)).toBeInTheDocument();
    expect(within(tile('Not earned by Duncit')).getByTestId('stat-value')).toHaveTextContent('₹6,400');
    expect(within(tile('Used the offer')).getByTestId('stat-hint')).toHaveTextContent('40% of the 10 given one');
    expect(within(tile('Hosted free of commission')).getByTestId('stat-value')).toHaveTextContent('3');
    expect(within(tile('Emails sent')).getByTestId('stat-hint')).toHaveTextContent('7 on WhatsApp · 3 failed');
    expect(screen.getByTestId('bar-Not earned')).toHaveTextContent('0,6400');
    expect(screen.getByTestId('bar-Pods')).toHaveTextContent('0,6');
    // A charge that grew because another was waived is not money given up.
    expect(screen.getByTestId('doughnut')).toHaveTextContent('Platform fee=2400 Host commission=4000 Venue commission=0 Club admin cut=900');
    expect(screen.getByTestId('doughnut-tip')).toHaveTextContent('Platform fee: ₹2,400');
    expect(screen.getByText('1. Diwali zero commission')).toHaveAttribute('href', '/commission-offers/off-1');
    expect(screen.getByText(/Running · No commission · 4 of 10 used it \(40%\) · 6 pods · ₹6,400 not earned/)).toBeInTheDocument();
    expect(screen.getByText('2. Arena')).toBeInTheDocument();
  });

  it('ranks a member with no name left by their id', async () => {
    const stats = makeStats({ top_members: [{ ...makeStats().top_members[0], name: '' }] });
    renderWithProviders(<OfferDashboardPage />, { mocks: [layout, offerCurrencyMock(), offerStatsMock({ offer_id: null, months: 12 }, stats)], path: '/', entry: '/' });
    expect(await screen.findByText('1. u1')).toBeInTheDocument();
  });

  it('says when nothing was given yet, and when it could not be read', async () => {
    const empty = makeStats({ monthly: [], campaigns: [], top_members: [], waived_platform_fee: 0, waived_host_commission: 0, waived_venue_commission: 0, waived_club_admin: 0 });
    const { unmount } = renderWithProviders(<OfferDashboardPage />, {
      mocks: [layout, offerCurrencyMock(), offerStatsMock({ offer_id: null, months: 12 }, empty)],
      path: '/',
      entry: '/',
    });
    expect(await screen.findByText('No commission offer yet.')).toBeInTheDocument();
    expect(screen.getAllByText('Nothing in this period yet.')).toHaveLength(3);
    unmount();
    const failed = { ...offerStatsMock({ offer_id: null, months: 12 }), result: undefined, error: new Error('down') };
    renderWithProviders(<OfferDashboardPage />, { mocks: [layout, offerCurrencyMock(), failed], path: '/', entry: '/' });
    expect(await screen.findByText('This could not be loaded. Please try again.')).toBeInTheDocument();
    expect(within(tile('Not earned by Duncit')).getByTestId('stat-value')).toHaveTextContent('—');
  });
});
