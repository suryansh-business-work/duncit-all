import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { Route } from 'react-router';
import type { MockedResponse } from '@apollo/client/testing';
import HostDetailsPage from '../../src/hosts/detail/HostDetailsPage';
import { hostDetailMock, hostPayload } from '../../src/hosts/__tests__/host-response';
import { SET_HOST_PRICING_INCLUSION } from '../../src/hosts/queries';
import VenueDetailsPage from '../../src/venues/detail/VenueDetailsPage';
import { makeVenue, venuePayload } from '../../src/venues/detail/__tests__/fixtures';
import { VENUE_DETAIL, type AdminVenueDetail } from '../../src/venues/detail/queries';
import { SET_VENUE_PRICING_INCLUSION } from '../../src/venues/editor/queries';
import { BOTH_INCLUDED, pricingDefaultsMock } from '../pricing-defaults';
import { renderWithProviders } from '../testkit';

/**
 * Venue offer pricing on a venue's and a host's own page: the Venues and Hosts
 * consoles are the only places it is set, so each tab must show what is stored,
 * write only what moved, read back what was saved, and lock for a viewer who
 * may not govern the record.
 */
const session = vi.hoisted(() => ({ roles: [] as string[] }));
vi.mock('@duncit/user-context', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useUserData: () => ({ user: { roles: session.roles } }),
}));

const HOST_ID = '66f2b3c4d5e6f708192a3b4c';
const HOST_USER = '66d1c2d3e4f5a6b7c8d9e0f1';
const GST = 'Venue GST included in the price';
const COMMISSION = 'Duncit commission included in the price';
const READ_ONLY = 'Only platform admins and the onboarding desk can change this.';
const SETTLED = { timeout: 4000 };

type Sent = Record<string, unknown>[];

/** The mutation, its variables kept in `sent`, answering `answer` (or refusing). */
const write = (query: MockedResponse['request']['query'], sent: Sent, answer: Record<string, unknown> | GraphQLError): MockedResponse => ({
  request: { query, variables: () => true },
  result: (variables: Record<string, unknown>) => {
    sent.push(variables);
    return answer instanceof GraphQLError ? { errors: [answer] } : { data: answer };
  },
});

const venuePage = (venue: AdminVenueDetail, mocks: MockedResponse[] = []) =>
  renderWithProviders(<></>, {
    mocks: [
      { request: { query: VENUE_DETAIL, variables: { venue_doc_id: 'venue-1' } }, result: { data: { venue: venuePayload(venue) } } },
      ...mocks,
    ],
    initialEntries: ['/venues/venue-1?selectedtab=pricing'],
    routes: <Route path="/venues/:venueId" element={<VenueDetailsPage />} />,
  });

const hostPage = (over: Parameters<typeof hostPayload>[0], mocks: MockedResponse[] = []) =>
  renderWithProviders(<></>, {
    mocks: [hostDetailMock(HOST_ID, hostPayload(over)), ...mocks],
    initialEntries: [`/hosts/${HOST_ID}?selectedtab=pricing`],
    routes: <Route path="/hosts/:hostId" element={<HostDetailsPage />} />,
  });

const sw = (name: string) => screen.getByRole('switch', { name });
const follow = (prefix: string, key: string) =>
  within(screen.getByTestId(`${prefix}-pricing-inclusion-${key}-follow`)).getByRole('checkbox');
const save = () => screen.getByRole('button', { name: 'Save pricing' });
const saveWhenReady = async () => {
  await waitFor(() => expect(save()).toBeEnabled(), SETTLED);
  fireEvent.click(save());
};

beforeEach(() => {
  session.roles = ['SUPER_ADMIN'];
  globalThis.localStorage.clear();
});

describe("a venue's page in the Venues console", () => {
  it('opens Venue offer pricing from its own tab, each switch as the venue stores it', async () => {
    venuePage(makeVenue({ venue_gst_inclusive: false, venue_commission_inclusive: null }), [pricingDefaultsMock()]);

    expect(await screen.findByRole('switch', { name: GST }, SETTLED)).not.toBeChecked();
    expect(screen.getByRole('tab', { name: 'Venue offer pricing' })).toHaveAttribute('aria-selected', 'true');
    expect(sw(GST)).toBeEnabled();
    // The commission follows Finance's default: shown on, and locked while it follows.
    expect(follow('venue', 'venue_commission_inclusive')).toBeChecked();
    expect(sw(COMMISSION)).toBeChecked();
    expect(sw(COMMISSION)).toBeDisabled();
    expect(save()).toBeDisabled();
    expect(screen.queryByText(READ_ONLY)).not.toBeInTheDocument();
  });

  it('sends only the switch that moved, for this venue, and reads back what was saved', async () => {
    const sent: Sent = [];
    venuePage(makeVenue({ venue_gst_inclusive: true, venue_commission_inclusive: false }), [
      pricingDefaultsMock(),
      write(SET_VENUE_PRICING_INCLUSION, sent, {
        setVenuePricingInclusion: { __typename: 'Venue', id: 'venue-1', venue_gst_inclusive: false, venue_commission_inclusive: false },
      }),
    ]);

    fireEvent.click(await screen.findByRole('switch', { name: GST }, SETTLED));
    await saveWhenReady();

    expect(await screen.findByText('Pricing settings saved', {}, SETTLED)).toBeInTheDocument();
    expect(sent).toEqual([{ venue_doc_id: 'venue-1', input: { venue_gst_inclusive: false } }]);
    // The answer is the Venue, so the page's own read moved: nothing is left to save.
    await waitFor(() => expect(save()).toBeDisabled(), SETTLED);
    expect(sw(GST)).not.toBeChecked();
  });

  it("hands a switch back to Finance's default as null", async () => {
    const sent: Sent = [];
    venuePage(makeVenue({ venue_gst_inclusive: false, venue_commission_inclusive: false }), [
      pricingDefaultsMock(),
      write(SET_VENUE_PRICING_INCLUSION, sent, {
        setVenuePricingInclusion: { __typename: 'Venue', id: 'venue-1', venue_gst_inclusive: false, venue_commission_inclusive: null },
      }),
    ]);

    await screen.findByRole('switch', { name: COMMISSION }, SETTLED);
    fireEvent.click(follow('venue', 'venue_commission_inclusive'));
    await saveWhenReady();

    await waitFor(() => expect(sent).toEqual([{ venue_doc_id: 'venue-1', input: { venue_commission_inclusive: null } }]), SETTLED);
    await waitFor(() => expect(sw(COMMISSION)).toBeChecked(), SETTLED);
  });

  it("shows the server's refusal and keeps the change on screen", async () => {
    const sent: Sent = [];
    venuePage(makeVenue({ venue_gst_inclusive: true, venue_commission_inclusive: true }), [
      pricingDefaultsMock(),
      write(SET_VENUE_PRICING_INCLUSION, sent, new GraphQLError('Access Denied', { extensions: { code: 'FORBIDDEN' } })),
    ]);

    fireEvent.click(await screen.findByRole('switch', { name: GST }, SETTLED));
    await saveWhenReady();

    expect(await screen.findByRole('alert', {}, SETTLED)).toHaveTextContent('Access Denied');
    expect(screen.queryByText('Pricing settings saved')).not.toBeInTheDocument();
    expect(sw(GST)).not.toBeChecked();
  });

  it('writes nothing when a switch is moved and handed straight back to what it was', async () => {
    const sent: Sent = [];
    venuePage(makeVenue({ venue_gst_inclusive: null, venue_commission_inclusive: true }), [
      pricingDefaultsMock(),
      write(SET_VENUE_PRICING_INCLUSION, sent, {}),
    ]);

    await screen.findByRole('switch', { name: GST }, SETTLED);
    // Its own position moves while it is unfollowed, then it follows again: still null.
    fireEvent.click(follow('venue', 'venue_gst_inclusive'));
    fireEvent.click(sw(GST));
    fireEvent.click(follow('venue', 'venue_gst_inclusive'));
    await saveWhenReady();

    expect(await screen.findByText('Pricing settings saved', {}, SETTLED)).toBeInTheDocument();
    expect(sent).toEqual([]);
  });

  it('shows the switches to a viewer who cannot govern, locked, with no Save and the reason', async () => {
    session.roles = ['ALL_VENUES_ACCESS'];
    venuePage(makeVenue({ venue_gst_inclusive: true, venue_commission_inclusive: false }), [pricingDefaultsMock()]);

    expect(await screen.findByRole('switch', { name: GST }, SETTLED)).toBeDisabled();
    expect(follow('venue', 'venue_commission_inclusive')).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save pricing' })).not.toBeInTheDocument();
    expect(screen.getByText(READ_ONLY)).toBeInTheDocument();
  });

  it("says the settings could not be read when Finance's defaults fail, instead of guessing them", async () => {
    venuePage(makeVenue(), [pricingDefaultsMock(BOTH_INCLUDED, new Error('offline'))]);

    expect(await screen.findByText('Could not load the pricing settings. Please try again.', {}, SETTLED)).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: GST })).not.toBeInTheDocument();
  });
});

describe("a host's page in the Hosts console", () => {
  it("saves the host's switch on their account and reads it back without another read", async () => {
    const sent: Sent = [];
    hostPage({ venue_gst_inclusive: null, venue_commission_inclusive: true }, [
      pricingDefaultsMock(),
      write(SET_HOST_PRICING_INCLUSION, sent, {
        setHostPricingInclusion: { __typename: 'VenuePricingInclusion', venue_gst_inclusive: null, venue_commission_inclusive: false },
      }),
    ]);

    await screen.findByRole('switch', { name: COMMISSION }, SETTLED);
    expect(screen.getByText(/Whether the prices this host offers venues/)).toBeInTheDocument();
    expect(screen.getAllByText(/Follow the venue’s setting/)).toHaveLength(2);
    fireEvent.click(sw(COMMISSION));
    await saveWhenReady();

    expect(await screen.findByText('Pricing settings saved', {}, SETTLED)).toBeInTheDocument();
    expect(sent).toEqual([{ user_id: HOST_USER, input: { venue_commission_inclusive: false } }]);
    // Written over the cached host: the form is clean and the summary above says it too.
    await waitFor(() => expect(save()).toBeDisabled(), SETTLED);
    expect(screen.getByText('Added on top')).toBeInTheDocument();
  });

  it('keeps the page as it was when the server answers with nothing', async () => {
    const sent: Sent = [];
    hostPage({ venue_gst_inclusive: true, venue_commission_inclusive: true }, [
      pricingDefaultsMock(),
      write(SET_HOST_PRICING_INCLUSION, sent, { setHostPricingInclusion: null }),
    ]);

    fireEvent.click(await screen.findByRole('switch', { name: GST }, SETTLED));
    await saveWhenReady();

    await waitFor(() => expect(sent).toHaveLength(1), SETTLED);
    expect(screen.queryByText('Added on top')).not.toBeInTheDocument();
    expect(sw(GST)).not.toBeChecked();
  });

  it('locks for a viewer who cannot govern', async () => {
    session.roles = ['ALL_HOSTS_ACCESS'];
    hostPage({ venue_gst_inclusive: true, venue_commission_inclusive: true }, [pricingDefaultsMock()]);

    expect(await screen.findByRole('switch', { name: GST }, SETTLED)).toBeDisabled();
    expect(screen.getByText(READ_ONLY)).toBeInTheDocument();
  });
});
