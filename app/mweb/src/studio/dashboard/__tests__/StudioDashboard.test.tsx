import { ApolloClient, ApolloLink, InMemoryCache } from '@apollo/client';
import { Observable } from '@apollo/client/utilities';
import { ApolloProvider } from '@apollo/client/react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@duncit/dialogs';
import { motion } from '@duncit/auth-tokens';
import { STUDIO_OPTION_LIST, type PartnerStudioMode, type StudioOptionItem, type SwitchableVenue } from '@duncit/utils';
import StudioDashboard from '../StudioDashboard';

const navigate = vi.fn();
vi.mock('react-router', async (importOriginal) => ({ ...(await importOriginal<object>()), useNavigate: () => navigate }));

let me: Record<string, unknown> | undefined;
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me }) }));

const venueParts = vi.fn();
vi.mock('@duncit/availability-calendar', () => ({
  VenueSetupCard: ({ venueId, onOpen }: { venueId: string; onOpen: (target: { path: string }) => void }) => (
    <button type="button" data-testid="setup-card" onClick={() => onOpen({ path: '/venues/settings' })}>
      {venueId}
    </button>
  ),
  UpcomingBookings: ({ venueId }: { venueId: string }) => <span data-testid="upcoming-bookings">{venueId}</span>,
}));
vi.mock('@duncit/venue-smart/home', () => ({
  VenueSmartHome: (props: { venueId: string; onOpen: (route: string) => void }) => {
    venueParts(props);
    return <span data-testid="smart-home">{props.venueId}</span>;
  },
}));

let productsVisible = true;
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useProductVisibility: () => ({ visible: productsVisible, pending: false }),
}));

type Answer = Record<string, unknown> | Error;
let answers: Record<string, Answer | ((variables: Record<string, unknown>) => Answer)>;
let sent: { name: string; variables: Record<string, unknown> }[];
const asked = (name: string) => sent.filter((op) => op.name === name).map((op) => op.variables);

/** Answers each operation by its name; one with no answer stays on its way. */
const link = new ApolloLink((operation) => {
  const name = operation.operationName ?? '';
  sent.push({ name, variables: operation.variables });
  return new Observable((observer) => {
    const script = answers[name];
    if (!script) return;
    const answer = typeof script === 'function' ? script(operation.variables) : script;
    Promise.resolve().then(() => {
      if (answer instanceof Error) {
        observer.error(answer);
        return;
      }
      observer.next({ data: answer });
      observer.complete();
    });
  });
});

const HALL: SwitchableVenue = { id: 'v-hall', venue_name: 'Hall', status: 'APPROVED' } as SwitchableVenue;

const currency = { __typename: 'PublicFinanceSettings', currency_symbol: '₹' };
const trend = (rows: [string, number, number][]) =>
  rows.map(([start, earning, pods]) => ({ __typename: 'PartnerDashboardTrend', start, unit: 'WEEK', earning, pods }));
const section = (over: Record<string, unknown> = {}) => ({
  __typename: 'PartnerDashboardMetrics',
  total_earning: 3000,
  number_of_pods: 4,
  trend: trend([
    ['2026-12-07T00:00:00.000Z', 1000, 1],
    ['2026-12-14T00:00:00.000Z', 2000, 3],
  ]),
  ...over,
});
const partner = (key: 'venue' | 'host' | 'club', over: Record<string, unknown> = {}) => ({
  publicFinanceSettings: currency,
  partnerDashboard: { __typename: 'PartnerDashboard', [key]: section(over) },
});
const brand = {
  publicFinanceSettings: currency,
  partnerEcommStats: {
    __typename: 'PartnerEcommStats',
    net_earnings: 900,
    gross_revenue: 1200,
    total_orders: 7,
    total_items_sold: 11,
    trend: [{ __typename: 'PartnerEcommTrend', start: '2026-12-07T00:00:00.000Z', unit: 'WEEK', earning: 900, orders: 7 }],
  },
};

const optionOf = (mode: PartnerStudioMode, key: string) => {
  const option = STUDIO_OPTION_LIST[mode].find((item) => item.key === key);
  if (!option) throw new Error(`${mode} has no ${key}`);
  return option;
};

type Menu = Parameters<typeof StudioDashboard>[0]['menu'];
const openOption = vi.fn();
const menuOf = (mode: PartnerStudioMode, counts: Record<string, number> = {}, items: readonly StudioOptionItem[] = STUDIO_OPTION_LIST[mode]) =>
  ({ sections: [{ items }], countFor: (item: StudioOptionItem) => counts[item.key] ?? 0, open: openOption }) as unknown as Menu;

const show = (mode: PartnerStudioMode, { menu = menuOf(mode), venue = null }: { menu?: Menu; venue?: SwitchableVenue | null } = {}) =>
  render(
    <ApolloProvider client={new ApolloClient({ link, cache: new InMemoryCache() })}>
      <MemoryRouter>
        <ConfirmProvider>
          <StudioDashboard mode={mode} menu={menu} venue={venue} />
        </ConfirmProvider>
      </MemoryRouter>
    </ApolloProvider>,
  );

const value = (id: string) => screen.getByTestId(`${id}-figure`).textContent;

beforeEach(() => {
  navigate.mockReset();
  openOption.mockReset();
  venueParts.mockReset();
  me = { first_name: ' Asha ', is_email_verified: true };
  productsVisible = true;
  answers = {};
  sent = [];
});

describe('a studio’s dashboard: earnings and activity', () => {
  it('rises its sections in turn, and holds still for less motion', () => {
    show('HOST');
    const css = Array.from(document.querySelectorAll('style'), (node) => node.textContent).join('');
    expect(css).toMatch(new RegExp(`nth-child\\(2\\)\\{[^}]*animation-delay:${motion.stagger}ms`));
    expect(css).toContain('prefers-reduced-motion');
  });

  it('greets the partner, then shows what they earned and how it moved', async () => {
    answers.StudioEarnings = partner('host');
    show('HOST');
    expect(screen.getByTestId('studio-dashboard-greeting')).toHaveTextContent('Hello, Asha');
    expect(screen.getByTestId('earnings-loading')).toHaveTextContent('Loading your earnings');
    expect(screen.queryByTestId('studio-activity')).not.toBeInTheDocument();

    expect(await screen.findByTestId('earnings-total')).toHaveTextContent('₹3,000');
    expect(screen.getByTestId('earnings-bar-2026-12-14T00:00:00.000Z')).toHaveStyle({ height: '100%' });
    expect(screen.getByTestId('earnings-bar-2026-12-07T00:00:00.000Z')).toHaveStyle({ height: '50%' });
    expect(within(screen.getByTestId('studio-earnings')).getByRole('img').getAttribute('aria-label')).toMatch(/₹1k.*₹2k/);
    expect(screen.getByTestId('earnings-caption')).toHaveTextContent('What you earned from pods you hosted in these dates.');
    // The second chart counts pods, not money.
    const activity = screen.getByTestId('studio-activity');
    expect(within(activity).getByRole('heading', { name: 'Pods hosted' })).toBeInTheDocument();
    expect(within(activity).getByRole('img').getAttribute('aria-label')).not.toContain('₹');
    expect(asked('StudioEarnings')[0]).toMatchObject({ venue_id: null, venue: false, host: true, club: false });
  });

  it('asks again for the period picked', async () => {
    answers.StudioEarnings = partner('club');
    show('CLUB');
    await screen.findByTestId('earnings-total');
    const before = asked('StudioEarnings').length;
    fireEvent.click(screen.getByTestId('period-THIS_WEEK'));
    await waitFor(() => expect(asked('StudioEarnings').length).toBeGreaterThan(before));
    expect(asked('StudioEarnings').at(-1)?.from).not.toBe(asked('StudioEarnings')[0]?.from);
    expect(asked('StudioClubKpis').at(-1)?.from).toBe(asked('StudioEarnings').at(-1)?.from);
  });

  it('says so when the period is empty, with no bars', async () => {
    answers.StudioEarnings = partner('host', { total_earning: 0, number_of_pods: 0, trend: trend([['2026-12-07T00:00:00.000Z', 0, 0]]) });
    show('HOST');
    expect(await screen.findByTestId('earnings-empty')).toHaveTextContent('No earnings in these dates yet.');
    expect(screen.getByTestId('activity-empty')).toHaveTextContent('No pods in these dates yet.');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('says when the earnings did not load, and reads them again on Try again', async () => {
    let answer: Answer = new Error('down');
    answers.StudioEarnings = () => answer;
    show('HOST');
    const failed = await screen.findByTestId('earnings-failed');
    expect(failed).toHaveTextContent('We couldn’t load your earnings.');
    answer = partner('host');
    fireEvent.click(within(failed).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('earnings-total')).toHaveTextContent('₹3,000');
  });

  it('draws an empty bar as a thin line with its zero over it', async () => {
    answers.StudioEarnings = partner('host', { trend: trend([['2026-12-07T00:00:00.000Z', 0, 0], ['2026-12-14T00:00:00.000Z', 3000, 4]]) });
    show('HOST');
    expect(await screen.findByTestId('earnings-bar-2026-12-07T00:00:00.000Z')).toHaveStyle({ height: '0%', minHeight: '4px' });
    expect(within(screen.getByTestId('earnings-bars')).getByText('₹0')).toBeInTheDocument();
  });
});

describe('a studio’s dashboard: key numbers', () => {
  it('shows a host’s pods, what is ahead, the payouts waiting and the wallet', async () => {
    const day = 86_400_000;
    const pod = (id: string, at: string | null) => ({ __typename: 'Pod', id, pod_date_time: at, pod_type: 'PAID', pod_hosts_id: [], pod_attendees: [], seats_taken: 0 });
    answers.StudioEarnings = partner('host');
    answers.HostDashboardMe = {
      me: { __typename: 'User', user_id: 'u-1', full_name: 'Asha' },
      myWallet: { __typename: 'Wallet', balance: 2500, currency_symbol: '₹', next_payout_at: null },
      myAccountHealth: { __typename: 'AccountHealth', total_score: 90, band: 'GOOD' },
      myHostEarningsSummary: { __typename: 'HostEarningsSummary', currency_symbol: '₹', lifetime_earnings: 0, pending_amount: 1500, pods_completed: 0, this_month_earnings: 0 },
    };
    answers.HostDashboardPods = {
      pods: [pod('p-1', new Date(Date.now() + day).toISOString()), pod('p-2', new Date(Date.now() - day).toISOString()), pod('p-3', null)],
    };
    show('HOST');
    // Not known yet reads as a dash, never as zero.
    expect(['host-pods', 'host-upcoming', 'host-pending', 'host-wallet'].map(value)).toEqual(['–', '–', '–', '–']);
    await waitFor(() => expect(['host-pods', 'host-upcoming', 'host-pending', 'host-wallet'].map(value)).toEqual(['4', '1', '₹1,500', '₹2,500']));
    expect(asked('HostDashboardPods')).toEqual([{ host_user_id: 'u-1' }]);
  });

  it('shows a club admin’s four figures', async () => {
    answers.StudioClubKpis = { clubAdminDashboard: { __typename: 'ClubAdminDashboard', kpis: { __typename: 'ClubAdminKpis', total_pods: 5, total_bookings: 40, fill_rate: 0.666, new_followers: 9 } } };
    show('CLUB');
    expect(['club-pods', 'club-bookings', 'club-fill', 'club-followers'].map(value)).toEqual(['–', '–', '–', '–']);
    // The seats filled read as a whole percentage.
    await waitFor(() => expect(['club-pods', 'club-bookings', 'club-fill', 'club-followers'].map(value)).toEqual(['5', '40', '67%', '9']));
  });

  it('shows a brand’s orders, items, sales and stock', async () => {
    answers.StudioBrandEarnings = brand;
    answers.StudioBrandStock = { availablePodProducts: [3, 0, 1].map((available_count, index) => ({ __typename: 'PodProduct', id: `p-${index}`, available_count })) };
    show('ECOMM');
    expect(['brand-orders', 'brand-items', 'brand-gross', 'brand-stock'].map(value)).toEqual(['–', '–', '–', '–']);
    await waitFor(() => expect(['brand-orders', 'brand-items', 'brand-gross', 'brand-stock'].map(value)).toEqual(['7', '11', '₹1,200', '2/3']));
    expect(screen.getByTestId('earnings-total')).toHaveTextContent('₹900');
    expect(asked('StudioEarnings')).toHaveLength(0);
  });

  it('shows and asks no brand figures while products are switched off', async () => {
    productsVisible = false;
    answers.StudioBrandEarnings = brand;
    show('ECOMM');
    await screen.findByTestId('earnings-total');
    expect(screen.queryByTestId('studio-highlights')).not.toBeInTheDocument();
    expect(asked('StudioBrandStock')).toHaveLength(0);
  });
});

describe('a studio’s dashboard: the picked venue', () => {
  const stats = { __typename: 'VenueOwnerStats', total_venues: 1, approved_venues: 1, total_capacity: 0, potential_earning: 0, booked_earning: 4500, upcoming_slots: 0, booked_slots: 6, pending_requests: 2 };

  it('is about that one venue: its earnings, events, requests, bookings and Venue Smart', async () => {
    answers.StudioEarnings = partner('venue');
    answers.VenueStudioOwnerStats = { venueOwnerStats: stats };
    answers.StudioVenueEvents = { venuePodsSummary: { __typename: 'VenuePodsSummary', events_conducted: 8, upcoming: 3, ongoing: 1 } };
    show('VENUE', { venue: HALL });
    expect(['venue-events-conducted', 'venue-events-upcoming', 'venue-events-live', 'venue-booked-value'].map(value)).toEqual(['–', '–', '–', '–']);
    await waitFor(() =>
      expect(['venue-events-conducted', 'venue-events-upcoming', 'venue-events-live', 'venue-requests', 'venue-booked', 'venue-booked-value'].map(value)).toEqual(['8', '3', '1', '2', '6', '₹4,500']),
    );
    expect(asked('StudioEarnings')[0]).toMatchObject({ venue_id: 'v-hall', venue: true });
    expect(asked('VenueStudioOwnerStats')).toEqual([{ venue_id: 'v-hall' }]);
    expect(asked('StudioVenueEvents')).toEqual([{ venue_id: 'v-hall' }]);
    expect(screen.getByTestId('upcoming-bookings')).toHaveTextContent('v-hall');
    expect(screen.getByTestId('smart-home')).toHaveTextContent('v-hall');
    expect(screen.queryByTestId('venue-not-live')).not.toBeInTheDocument();
  });

  it('says when the venue is not live yet', () => {
    show('VENUE', { venue: { ...HALL, status: 'PENDING' } as SwitchableVenue });
    expect(screen.getByTestId('venue-not-live')).toHaveTextContent('Your venue is not live yet.');
  });

  it('waits for a venue before asking for any figure', () => {
    show('VENUE');
    expect(sent.map((op) => op.name)).not.toContain('StudioEarnings');
    expect(screen.queryByTestId('studio-highlights')).not.toBeInTheDocument();
    expect(screen.queryByTestId('setup-card')).not.toBeInTheDocument();
  });

  it('opens the setup step and the Venue Smart pages on their mWeb paths', () => {
    show('VENUE', { venue: HALL });
    fireEvent.click(screen.getByTestId('setup-card'));
    expect(navigate).toHaveBeenLastCalledWith('/venues/settings');
    const { onOpen } = venueParts.mock.lastCall?.[0] as { onOpen: (route: string) => void };
    onOpen('VenueSmartKitchen');
    expect(navigate).toHaveBeenLastCalledWith('/venues/smart/kitchen');
    navigate.mockReset();
    // A page this version does not know opens nothing rather than a dead end.
    onOpen('SomethingNewer');
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('a studio’s dashboard: options', () => {
  it('lists what is waiting with its count, and opens it', () => {
    show('HOST', { menu: menuOf('HOST', { 'pod-requests': 3 }) });
    const waiting = within(screen.getByTestId('studio-attention')).getAllByRole('button');
    expect(waiting).toHaveLength(1);
    expect(waiting[0]).toHaveAccessibleName('Pod Requests From Venues, 3');
    fireEvent.click(waiting[0] as HTMLElement);
    expect(openOption).toHaveBeenCalledWith({ mode: 'HOST', item: optionOf('HOST', 'pod-requests') });
  });

  it('offers the everyday options in the studio app’s order, and opens the picked one', () => {
    show('HOST');
    expect(screen.queryByTestId('studio-attention')).not.toBeInTheDocument();
    const actions = within(screen.getByTestId('studio-quick-actions')).getAllByTestId(/^quick-action-/);
    expect(actions.map((action) => action.dataset.testid)).toEqual(['create', 'pods', 'pod-requests', 'event-requests', 'nearby', 'share'].map((key) => `quick-action-${key}`));
    fireEvent.click(screen.getByTestId('quick-action-create'));
    expect(openOption).toHaveBeenCalledWith({ mode: 'HOST', item: optionOf('HOST', 'create') });
  });

  it('leaves the quick actions out when Admin switched every one off', () => {
    show('HOST', { menu: menuOf('HOST', {}, []) });
    expect(screen.queryByTestId('studio-quick-actions')).not.toBeInTheDocument();
  });

  it('opens the detailed dashboard from its last line', () => {
    show('HOST');
    fireEvent.click(screen.getByTestId('studio-dashboard-full-open'));
    expect(navigate).toHaveBeenCalledWith(optionOf('HOST', 'dashboard').path);
  });

  it('greets without a name until the account is in', () => {
    me = undefined;
    show('CLUB');
    expect(screen.getByTestId('studio-dashboard-greeting')).toHaveTextContent(/^Hello$/);
  });

  it('keeps an option behind the verified-email message', async () => {
    me = { is_email_verified: false, email: 'a@duncit.test' };
    show('HOST');
    fireEvent.click(screen.getByTestId('quick-action-create'));
    expect(await screen.findByRole('dialog', { name: 'Verify your email first' })).toBeInTheDocument();
    expect(openOption).not.toHaveBeenCalled();
  });
});
