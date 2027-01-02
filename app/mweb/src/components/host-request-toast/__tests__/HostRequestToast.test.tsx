import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { gql } from '@apollo/client';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REJECT_VENUE_COUNTER_OFFER_SDL, type HostVenueRequestUpdate, type QuickResubmit } from '@duncit/utils';

import VenueRequestToast from '../../venue-request-toast';
import { HOST_REREQUEST_CHECK, HOST_REREQUEST_POD } from '../queries';

const h = vi.hoisted(() => ({
  me: { roles: ['HOST'] } as { roles: string[] } | undefined,
  query: vi.fn(),
  offer: null as object | null,
  offerError: undefined as Error | undefined,
  warn: vi.fn(),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
  dialog: null as { offerPrefill?: unknown; quick: QuickResubmit } | null,
}));
vi.mock('../../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: h.me }) }));
vi.mock('../../../apollo', () => ({ apolloClient: { query: h.query, mutate: vi.fn() } }));
vi.mock('../../notify', () => ({ notifyError: h.notifyError, notifySuccess: h.notifySuccess }));
vi.mock('@duncit/logs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, mWeb: { ...actual.logs.mWeb, warn: h.warn } } };
});
vi.mock('../../../utils/dateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: () => '5 Jan, 6 PM', formatTime: () => '8 PM' }),
}));
vi.mock('@duncit/availability-calendar', () => ({
  usePodVenueOffer: () => ({ offer: h.offer, error: h.offerError }),
  offerTermsLabel: (_t: unknown, model: string, rate: number) => `${model} ${rate}`,
  rupees: (value: number) => `Rs ${value}`,
  HostOfferActions: ({ onDone }: { onDone: () => void }) => (
    <button type="button" onClick={onDone}>
      answer the counter
    </button>
  ),
}));
vi.mock('../../../pages/host-manage-page/venue-requests/VenueRequestReach', () => ({
  default: ({ podId }: { podId: string }) => <div data-testid={`reach-${podId}`} />,
}));
vi.mock('../../../pages/host-manage-page/HostPodActionsBridge', () => ({
  default: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@duncit/host-pod-actions', () => ({
  PodResubmitDialog: (props: { pod: { pod_title: string } | null; offerPrefill?: unknown; quick: QuickResubmit; onClose: () => void; onSaved: () => void }) => {
    h.dialog = props;
    return (
      <div data-testid="quick-dialog">
        <span data-testid="quick-pod">{props.pod?.pod_title ?? ''}</span>
        <span data-testid="quick-hint">{props.quick.hint}</span>
        <button type="button" onClick={props.onClose}>
          close quick
        </button>
        <button type="button" onClick={props.onSaved}>
          save quick
        </button>
      </div>
    );
  },
}));

class Observer {
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
}

const update = (over: Partial<HostVenueRequestUpdate> = {}): HostVenueRequestUpdate => ({
  kind: 'REJECTED',
  pod_id: 'pod-1',
  pod_title: 'Rooftop Jam',
  pod_type: 'PAID',
  no_of_spots: 20,
  venue_id: 'venue-1',
  venue_name: 'Sky Deck',
  start_at: '2027-01-05T12:30:00.000Z',
  end_at: '2027-01-05T14:30:00.000Z',
  reason: null,
  happened_at: '2027-01-02T00:00:00.000Z',
  auto_cancel_in_seconds: null,
  terms: null,
  ...over,
});
const countered = (over: Partial<HostVenueRequestUpdate> = {}) =>
  update({ kind: 'COUNTERED', auto_cancel_in_seconds: 7200, ...over });
const answer = (...rows: HostVenueRequestUpdate[]) => h.query.mockResolvedValue({ data: { hostVenueRequestUpdates: rows } });

const podMock = (error?: Error): MockedResponse => ({
  request: { query: HOST_REREQUEST_POD, variables: { pod_doc_id: 'pod-1' } },
  ...(error
    ? { error }
    : {
        result: {
          data: {
            pod: {
              __typename: 'Pod',
              id: 'pod-1',
              pod_title: 'Rooftop Jam',
              pod_description: 'Acoustic evening',
              pod_images_and_videos: [],
              venue_id: 'venue-1',
              venue_approval_status: 'DECLINED',
              no_of_spots: 20,
              pod_type: 'PAID',
            },
          },
        },
      }),
});
const NEXT = { venue_id: 'venue-2', venue_offer: { rate: 500 } };
const checkMock = (ok: boolean, message: string | null = null): MockedResponse => ({
  request: { query: HOST_REREQUEST_CHECK, variables: { venue_id: 'venue-2', offer: NEXT.venue_offer } },
  result: { data: { venueOfferQuote: { __typename: 'VenueOfferQuote', ok, message } } },
});
const rejected = vi.fn(() => ({ data: { rejectVenueCounterOffer: true } }));
const rejectMock: MockedResponse = {
  request: { query: gql(REJECT_VENUE_COUNTER_OFFER_SDL), variables: { pod_id: 'pod-1' } },
  result: rejected,
};

function Where() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      {/* Not an <output>: that is a status region too, and the card has its own. */}
      <span data-testid="where">{pathname}</span>
      <button type="button" onClick={() => navigate('/explore')}>
        leave home
      </button>
    </>
  );
}

const mount = async (mocks: MockedResponse[] = [], path = '/') => {
  const view = render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
      <MemoryRouter initialEntries={[path]}>
        <VenueRequestToast />
        <Where />
      </MemoryRouter>
    </MockedProvider>,
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return view;
};
const card = () => screen.queryByTestId('host-request-toast');
const openCard = (action: RegExp) => fireEvent.click(screen.getByRole('button', { name: action }));
const sheet = () => screen.queryByTestId('host-request-sheet');

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', Observer);
  h.me = { roles: ['HOST'] };
  h.query.mockReset();
  h.offer = null;
  h.offerError = undefined;
  h.dialog = null;
  vi.clearAllMocks();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('HostRequestToast card', () => {
  it.each([
    ['a member who does not host', { roles: ['USER'] }, '/'],
    ['nobody signed in', undefined, '/'],
    ['a page that is not home', { roles: ['HOST'] }, '/explore'],
  ])('reads nothing for %s', async (_name, me, path) => {
    h.me = me;
    await mount([], path);
    expect(h.query).not.toHaveBeenCalled();
    expect(card()).not.toBeInTheDocument();
  });

  it('keeps an empty status region while there is nothing to say', async () => {
    answer();
    await mount([], '/host/dashboard');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(card()).not.toBeInTheDocument();
  });

  it('treats a response with no list as nothing to say', async () => {
    h.query.mockResolvedValue({ data: undefined });
    await mount();
    expect(card()).not.toBeInTheDocument();
  });

  it.each([
    ['COUNTERED', 'The venue sent a counter offer', 'Reply before the time ends', /Reply or change venue/],
    ['REJECTED', 'The venue rejected your request', 'Pick another venue and send it again', /Choose another venue/],
    ['EXPIRED', 'Request auto-cancelled: time ran out', 'No reply came in time. Send it again', /Choose another venue/],
  ] as const)('words a %s update for what happened', async (kind, title, caption, action) => {
    answer(update({ kind }));
    await mount();
    expect(screen.getByRole('status')).toHaveTextContent(title);
    expect(card()).toHaveTextContent(title);
    expect(card()).toHaveTextContent(caption);
    expect(card()).toHaveTextContent('Sky Deck · Rooftop Jam');
    expect(screen.getByRole('button', { name: action })).toBeInTheDocument();
  });

  it('logs a failed read under its own name', async () => {
    h.query.mockRejectedValue(new Error('offline'));
    await mount();
    expect(h.warn).toHaveBeenCalledWith('hostRequestToast', 'load', { error: expect.any(Error) });
  });

  it('stands above the venue owner’s own card, and pages keep clear of both', async () => {
    h.me = { roles: ['HOST', 'VENUE_OWNER'] };
    const waiting = { slot_id: 's1', venue_id: 'v9', venue_name: 'My Hall', pod_id: 'pod-9', pod_title: 'Their Pod', start_at: '2027-01-05T12:30:00.000Z' };
    h.query.mockImplementation(async () => ({ data: { hostVenueRequestUpdates: [update()], venueSlotRequests: [waiting] } }));
    const view = await mount();

    const host = screen.getByTestId('host-request-toast');
    const venue = screen.getByTestId('venue-request-toast');
    expect(host.compareDocumentPosition(venue)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const room = () => document.documentElement.style.getPropertyValue('--duncit-venue-toast-room');
    expect(room()).toBe('16px');
    view.unmount();
    expect(room()).toBe('');
  });

  it('counts several and lists each with what happened to it', async () => {
    answer(countered(), update({ pod_id: 'pod-2', pod_title: 'Chess night', venue_name: 'Cafe Nine' }));
    await mount();
    expect(card()).toHaveTextContent('2 updates on your venue requests');
    openCard(/Reply or change venue/);
    const list = screen.getByRole('list', { name: 'Venue request updates' });
    expect(list).toHaveTextContent('Counter offer · Rooftop Jam');
    expect(list).toHaveTextContent('Rejected · Chess night');
    fireEvent.click(screen.getByRole('button', { name: 'Open Chess night at Cafe Nine' }));
    expect(within(sheet() as HTMLElement).getByText('Cafe Nine · Chess night')).toBeInTheDocument();
  });
});

describe('the sheet', () => {
  it('shows a rejection with its reason, the other actions and the way to the request page', async () => {
    answer(update({ reason: 'Closed that day' }));
    await mount();
    openCard(/Choose another venue/);

    expect(screen.getByTestId('host-request-reason')).toHaveTextContent('Reason: Closed that day');
    expect(screen.getByText('5 Jan, 6 PM – 8 PM')).toBeInTheDocument();
    expect(screen.getByTestId('reach-pod-1')).toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('host-request-open-page'));

    expect(screen.getByTestId('where')).toHaveTextContent('/host/pod-pending/pod-1');
    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
  });

  it.each([
    ['EXPIRED', 'No reply came in time. Send it again'],
    ['REJECTED', 'Pick another venue and send it again'],
  ] as const)('says what a %s request without a reason means', async (kind, words) => {
    answer(update({ kind }));
    await mount();
    openCard(/Choose another venue/);
    expect(screen.getByTestId('host-request-reason')).toHaveTextContent(words);
  });

  it('closes on its close button', async () => {
    answer(update());
    await mount();
    openCard(/Choose another venue/);
    fireEvent.click(screen.getByTestId('host-request-sheet-close'));
    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
  });

  it('is put away for good when the host leaves home', async () => {
    answer(update());
    await mount();
    openCard(/Choose another venue/);
    fireEvent.click(screen.getByText('leave home'));
    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
    expect(card()).not.toBeInTheDocument();
  });

  it('shows the counter with its price, note and answers, and closes once answered', async () => {
    h.offer = {
      model: 'PER_GUEST',
      rate: 500,
      quote: { venue_payout: 100, total: 13_000 },
      quote_min: { venue_payout: 50, total: 3900 },
      counter: {
        model: 'PER_GUEST',
        rate: 650,
        note: 'Weekend rate',
        quote: { venue_payout: 100, total: 13_000 },
        quote_min: { venue_payout: 50, total: 3900 },
      },
    };
    answer(countered());
    await mount();
    openCard(/Reply or change venue/);

    const summary = screen.getByTestId('host-counter-summary');
    expect(summary).toHaveTextContent('PER_GUEST 650');
    expect(summary).toHaveTextContent('You pay Rs 3900 – Rs 13000');
    expect(summary).toHaveTextContent('Weekend rate');
    expect(screen.queryByTestId('host-request-reason')).not.toBeInTheDocument();
    expect(within(sheet() as HTMLElement).getByRole('timer')).toHaveTextContent('2:00:00');

    fireEvent.click(screen.getByText('answer the counter'));
    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
  });

  it('quotes no amount for a free arrangement and no line for a missing note', async () => {
    h.offer = { model: 'FREE', rate: 0, note: '', quote: { venue_payout: 0, total: 0 } };
    answer(countered());
    await mount();
    openCard(/Reply or change venue/);

    expect(screen.getByTestId('host-counter-summary')).toHaveTextContent('FREE 0');
    expect(screen.getByTestId('host-counter-summary')).not.toHaveTextContent('You pay');
  });

  it('shows nothing for the counter until it is read, and says so if it cannot be', async () => {
    answer(countered());
    await mount();
    openCard(/Reply or change venue/);
    expect(screen.queryByTestId('host-counter-summary')).not.toBeInTheDocument();

    h.offerError = new Error('forbidden');
    fireEvent.click(screen.getByTestId('host-request-sheet-close'));
    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
    openCard(/Reply or change venue/);
    expect(screen.getByText('Could not load this request. Try again.')).toBeInTheDocument();
  });
});

describe('choosing a different venue', () => {
  const pick = async () => {
    openCard(/Choose another venue|Reply or change venue/);
    fireEvent.click(screen.getByTestId('host-request-choose-venue'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };

  it('opens the fast form filled from the last request, and reports what was sent', async () => {
    const terms = { model: 'PER_GUEST', rate: 500, pets: false, offerings: ['Projector'], note: '', space_label: '' };
    answer(update({ terms }));
    await mount([podMock()]);
    await pick();

    await waitFor(() => expect(screen.getByTestId('quick-pod')).toHaveTextContent('Rooftop Jam'));
    expect(screen.getByTestId('quick-hint')).toHaveTextContent('Your last offer is filled in. Pick a venue and a time.');
    expect(h.dialog?.offerPrefill).toMatchObject({ rate: 500, start_at: '2027-01-05T12:30:00.000Z' });
    expect(h.dialog?.quick).toMatchObject({
      title: 'Send to another venue',
      cta: 'Send request',
      moreLabel: 'More options',
      excludeVenueId: 'venue-1',
      keepWindow: { start: '2027-01-05T12:30:00.000Z', end: '2027-01-05T14:30:00.000Z' },
    });
    // A request that already ended holds nothing to give up first.
    await act(async () => h.dialog?.quick.beforeSend?.(NEXT));
    expect(rejected).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('save quick'));
    expect(h.notifySuccess).toHaveBeenCalledWith('Request sent to the venue');
    expect(screen.queryByTestId('quick-dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
  });

  it('offers the same venue again after it only ran out of time, and closes on cancel', async () => {
    answer(update({ kind: 'EXPIRED' }));
    await mount([podMock()]);
    await pick();

    expect(h.dialog?.quick.excludeVenueId).toBeUndefined();
    fireEvent.click(screen.getByText('close quick'));
    expect(screen.queryByTestId('quick-dialog')).not.toBeInTheDocument();
    expect(sheet()).toBeInTheDocument();
  });

  it('says so and closes when the pod cannot be read', async () => {
    answer(update());
    await mount([podMock(new Error('Forbidden'))]);
    await pick();

    await waitFor(() => expect(h.notifyError).toHaveBeenCalledWith('Forbidden'));
    expect(h.warn).toHaveBeenCalledWith('hostRequestToast', 'loadPod', { podId: 'pod-1', error: expect.any(Error) });
    expect(screen.queryByTestId('quick-dialog')).not.toBeInTheDocument();
  });

  it('declines the open counter once, after the new venue says it can take the request', async () => {
    answer(countered());
    await mount([podMock(), checkMock(true), rejectMock]);
    await pick();
    expect(screen.getByTestId('quick-hint')).toHaveTextContent('Sending this declines the counter offer from Sky Deck.');

    await act(async () => h.dialog?.quick.beforeSend?.(NEXT));

    expect(rejected).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId('quick-hint')).toHaveTextContent('The counter offer is declined'));
    // A retry after a failed send asks nothing and declines nothing again.
    await act(async () => h.dialog?.quick.beforeSend?.(NEXT));
    expect(rejected).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['its own reason', 'Too few guests for this venue', 'Too few guests for this venue'],
    ['a standard line', null, 'This venue cannot take the request. Pick another time or venue.'],
  ])('keeps the counter when the new venue refuses, giving %s', async (_name, message, shown) => {
    answer(countered());
    await mount([podMock(), checkMock(false, message)]);
    await pick();

    await expect(h.dialog?.quick.beforeSend?.(NEXT)).rejects.toThrow(shown);
    expect(rejected).not.toHaveBeenCalled();
  });
});

describe('a rejected external venue', () => {
  const external = () => update({ own_venue: true, venue_id: '', venue_name: 'Chai Courtyard', reason: 'No photos' });
  const open = async (mocks: MockedResponse[] = []) => {
    answer(external());
    await mount(mocks);
    openCard(/Fix and resend/);
  };

  it('says Duncit did not approve it, gives the reason and leads to the fix', async () => {
    await open();
    expect(screen.getByText('Fix the venue or pick another, then resend')).toBeInTheDocument();
    expect(screen.getByTestId('host-request-reason')).toHaveTextContent('Reason: No photos');
    expect(screen.queryByTestId('reach-pod-1')).not.toBeInTheDocument();
    expect(screen.queryByTestId('host-request-open-page')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('own-venue-fix'));
    expect(screen.getByTestId('where')).toHaveTextContent('/host/pod-pending/pod-1');
  });

  it('offers a Duncit venue in the same sheet', async () => {
    await open([podMock()]);
    fireEvent.click(screen.getByTestId('own-venue-use-duncit'));
    await waitFor(() => expect(screen.getByTestId('quick-pod')).toHaveTextContent('Rooftop Jam'));
    expect(screen.getByTestId('quick-hint')).toHaveTextContent('Pick a Duncit venue, a time and your price.');
    fireEvent.click(screen.getByRole('button', { name: 'save quick' }));
    await waitFor(() => expect(sheet()).not.toBeInTheDocument());
  });
});
