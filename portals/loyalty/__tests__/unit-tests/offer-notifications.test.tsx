/**
 * Loyalty > Offer Notifications: the list of sent offers, and the new-offer
 * page, which sends nothing until it is confirmed and offers no send to a
 * read-only seat.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { NewOfferNotificationPage, OfferNotificationsPage } from '../../src/pages/offer-notifications';
import { OFFER_CITIES, SEND_TIMED_OFFER, type TimedOffer } from '../../src/pages/offer-notifications/queries';
import { COIN_USER_SEARCH } from '../../src/pages/duncit-coin/queries';
import { renderWithProviders } from '../testkit';
import { resetTableControls, tableControls } from './mocks/table';
import { resetUserContext, userContextControls } from './mocks/user-context';
import { notifySuccess } from './mocks/dialogs';

const offer = (over: Partial<TimedOffer> = {}): TimedOffer => ({
  id: 'c-1',
  code: 'POD10',
  title: 'Book your pod',
  message: 'Save 10%',
  discount_pct: 10,
  audience: 'ALL',
  sent_at: '2027-01-02T10:00:00.000Z',
  expires_at: '2027-01-02T12:00:00.000Z',
  is_running: true,
  recipient_count: 3,
  delivered_count: 2,
  used_count: 1,
  ...over,
});

const type = (name: RegExp, value: string) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
const choose = async (select: RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: select }));
  fireEvent.click(await screen.findByRole('option', { name: option }));
};
const fill = () => {
  type(/^Notification title/, 'Book your pod');
  type(/^Message/, 'Save 10%');
  type(/^Coupon code/, 'pod10');
  type(/^Discount/, '10');
  type(/^Ends in/, '2');
};
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Send notification' }));
const confirm = async () => fireEvent.click(await screen.findByTestId('confirm-dialog-confirm'));

const sent = vi.fn();
const sendMock = {
  request: { query: SEND_TIMED_OFFER, variables: () => true },
  result: (variables: unknown) => {
    sent(variables);
    return {
      data: {
        sendTimedOffer: { __typename: 'TimedOffer', id: 'c-1', code: 'POD10', recipient_count: 3, delivered_count: 2 },
      },
    };
  },
};
const cities = {
  request: { query: OFFER_CITIES },
  result: { data: { locations: [{ __typename: 'Location', id: 'city-1', location_name: 'Lucknow' }] } },
};
const openNew = (mocks: unknown[] = []) =>
  renderWithProviders(<NewOfferNotificationPage />, {
    path: '/offer-notifications/new',
    entry: '/offer-notifications/new',
    mocks: mocks as never,
  });

beforeEach(() => {
  vi.clearAllMocks();
  resetTableControls();
  resetUserContext();
  userContextControls.user = { roles: ['LOYALTY_MANAGER'] };
});

describe('the list', () => {
  it('shows what was sent, to whom and whether it still runs, and opens a coupon', async () => {
    tableControls.rowsByKey = {
      timedOffersTable: [
        offer(),
        offer({ id: 'c-2', audience: 'CITY', is_running: false }),
        offer({ id: 'c-3', audience: 'MEMBERS' }),
      ],
    };
    renderWithProviders(<OfferNotificationsPage />, { path: '/offer-notifications', entry: '/offer-notifications' });

    expect(await screen.findAllByTestId('table-row')).toHaveLength(3);
    expect(screen.getByText('All members')).toBeInTheDocument();
    expect(screen.getByText('Members of one city')).toBeInTheDocument();
    expect(screen.getByText('Chosen members')).toBeInTheDocument();
    expect(screen.getAllByText('Running')).toHaveLength(2);
    expect(screen.getByText('Ended')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New offer' })).toHaveAttribute('href', '/offer-notifications/new');

    fireEvent.click(screen.getAllByTestId('row-open')[0]);
    expect(await screen.findByTestId('location-other')).toBeInTheDocument();
  });

  it('gives a read-only seat no way to send', () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    renderWithProviders(<OfferNotificationsPage />);
    expect(screen.queryByRole('link', { name: 'New offer' })).not.toBeInTheDocument();
  });
});

describe('a new offer', () => {
  it('is not offered to a read-only seat', () => {
    userContextControls.user = { roles: ['FINANCE_USER'] };
    openNew();
    expect(screen.getByTestId('location-other')).toBeInTheDocument();
  });

  it('sends once, and only after it is confirmed', async () => {
    openNew([sendMock]);
    fill();
    submit();
    const dialog = await screen.findByTestId('confirm-dialog');
    expect(within(dialog).getByTestId('confirm-dialog-message')).toHaveTextContent('POD10');
    fireEvent.click(within(dialog).getByTestId('confirm-dialog-cancel'));
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
    expect(sent).not.toHaveBeenCalled();

    submit();
    await confirm();
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith('Offer sent to 3 members'));
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0][0]).toMatchObject({
      input: { code: 'POD10', discount_pct: 10, duration_minutes: 120, audience: 'ALL', request_key: expect.any(String) },
    });
    expect(screen.getByTestId('location-other')).toBeInTheDocument();
  });

  it('shows the server’s refusal and keeps the form', async () => {
    openNew([
      {
        request: { query: SEND_TIMED_OFFER, variables: () => true },
        error: new Error('A coupon with this code already exists'),
      },
    ]);
    fill();
    submit();
    await confirm();
    expect(await screen.findByText('A coupon with this code already exists')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: /^Coupon code/ })).toHaveValue('pod10');
  });

  it('asks for a city and sends to that one', async () => {
    openNew([cities, sendMock]);
    fill();
    await choose(/^Send to/, 'Members of one city');
    submit();
    expect(await screen.findByText('Pick a city.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('combobox', { name: /^City/ })).not.toHaveAttribute('aria-disabled'));
    await choose(/^City/, 'Lucknow');
    submit();
    await confirm();
    await waitFor(() => expect(sent).toHaveBeenCalled());
    expect(sent.mock.calls[0][0]).toMatchObject({ input: { audience: 'CITY', location_id: 'city-1' } });
  });

  it('says when the cities cannot be read', async () => {
    openNew([{ request: { query: OFFER_CITIES }, error: new Error('Cities are unavailable') }]);
    await choose(/^Send to/, 'Members of one city');
    expect(await screen.findByText('Cities are unavailable')).toBeInTheDocument();
  });

  it('asks for members and sends to the ones picked', async () => {
    openNew([
      {
        request: { query: COIN_USER_SEARCH, variables: () => true },
        result: {
          data: {
            coinUserSearch: [
              { __typename: 'CoinUserOption', id: 'u1', full_name: 'Meera Nair', email: 'meera@example.test', phone: '', balance: 0 },
            ],
          },
        },
      },
      sendMock,
    ]);
    fill();
    await choose(/^Send to/, 'Chosen members');
    submit();
    expect(await screen.findByText('Pick at least one member.')).toBeInTheDocument();
    const picker = screen.getByRole('combobox', { name: /^Members/ });
    fireEvent.change(picker, { target: { value: 'meera' } });
    fireEvent.click(await screen.findByRole('option', { name: /Meera Nair/ }));
    submit();
    await confirm();
    await waitFor(() => expect(sent).toHaveBeenCalled());
    expect(sent.mock.calls[0][0]).toMatchObject({ input: { audience: 'MEMBERS', member_ids: ['u1'] } });
  });
});
