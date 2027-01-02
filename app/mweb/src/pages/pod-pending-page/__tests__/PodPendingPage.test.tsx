import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it, vi } from 'vitest';
import PodPendingPage from '..';
import { HOST_POD_PENDING_VIEW, type PodPendingView } from '../queries';

// Deterministic date output — the admin-configured formatter is covered by its
// own suite; this test asserts the page wiring.
vi.mock('../../../components/host-request-toast/HostRequestActions', () => ({
  default: ({ venueId, update, onSent }: { venueId: string; update: { kind: string } | null; onSent: () => void }) => (
    <button type="button" data-testid="host-request-actions" onClick={() => onSent()}>
      {`${venueId} ${update?.kind ?? 'none'}`}
    </button>
  ),
}));

vi.mock('../../../utils/dateFormat', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../utils/dateFormat')>()),
  useDateFormat: () => ({
    formatDateTime: () => '12 Aug 2026, 18:00',
    formatTime: () => '21:00',
  }),
}));

const view: PodPendingView = {
  pod: {
    id: 'pod-doc-1',
    pod_title: 'Sunset Rooftop Jam',
    pod_images_and_videos: [{ url: 'https://img.test/cover.jpg', type: 'IMAGE' }],
    pod_date_time: '2026-08-12T12:30:00.000Z',
    pod_end_date_time: '2026-08-12T15:30:00.000Z',
    place_label: 'The Loft',
    place_detail: 'Indiranagar',
    venue_approval_status: 'PENDING',
    pod_type: 'PAID',
  },
  category_name: 'Music',
  expected_earnings: 4200,
  currency_symbol: '₹',
  venue: {
    venue_id: 'v1',
    venue_name: 'The Loft',
    contact_person: 'Asha Rao',
    phone: '+91 98765 43210',
    email: 'venue@loft.test',
    address: '12 Main St',
    lat: 12.9,
    lng: 77.6,
  },
  club_admin: {
    user_id: 'u9',
    name: 'Rahul Menon',
    profile_photo: 'https://img.test/admin.jpg',
    phone: '+91 90000 11111',
    whatsapp: '+91 90000 11111',
    email: 'admin@duncit.test',
  },
  request_update: null,
};

const requestUpdate = (kind: 'COUNTERED' | 'REJECTED' | 'EXPIRED') => ({
  __typename: 'HostVenueRequestUpdate',
  kind,
  pod_id: 'pod-doc-1',
  pod_title: 'Sunset Rooftop Jam',
  pod_type: 'PAID',
  no_of_spots: 20,
  venue_id: 'v1',
  venue_name: 'The Loft',
  start_at: '2026-08-12T12:30:00.000Z',
  end_at: '2026-08-12T15:30:00.000Z',
  reason: null,
  happened_at: '2026-08-01T00:00:00.000Z',
  auto_cancel_in_seconds: null,
  terms: null,
});

const viewMock = (data: PodPendingView | null, error?: Error) => ({
  request: { query: HOST_POD_PENDING_VIEW, variables: { pod_doc_id: 'pod-doc-1' } },
  ...(error ? { error } : { result: { data: { hostPodPendingView: data } } }),
});

const renderPage = (mocks: unknown[]) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      <MemoryRouter initialEntries={['/host/pod-pending/pod-doc-1']}>
        <Routes>
          <Route path="/host/pod-pending/:podId" element={<PodPendingPage />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

describe('PodPendingPage (native PodPendingScreen twin, rule 27)', () => {
  it('shows the spinner while the pending view loads', () => {
    renderPage([viewMock(view)]);
    expect(screen.getByTestId('pod-pending-loading')).toBeInTheDocument();
    // Until the pod is known the bar names neither a slot request nor a review.
    expect(screen.getByTestId('page-back-header-title')).toBeEmptyDOMElement();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('renders the banner, pod summary, venue card and club-admin card', async () => {
    renderPage([viewMock(view)]);
    expect(await screen.findByTestId('pod-pending-banner')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Slot Request Sent' })).toBeInTheDocument();
    expect(
      screen.getByText('Your Pod will go live once the venue accepts your slot request.'),
    ).toBeInTheDocument();

    expect(screen.getByText('Sunset Rooftop Jam')).toBeInTheDocument();
    expect(screen.getByTestId('pod-pending-image')).toHaveAttribute(
      'src',
      'https://img.test/cover.jpg',
    );
    expect(screen.getByTestId('pod-pending-when')).toHaveTextContent('12 Aug 2026, 18:00 → 21:00');
    expect(screen.getByTestId('pod-pending-earnings')).toHaveTextContent('4200');
    expect(screen.getByTestId('pod-pending-location')).toHaveTextContent('The Loft · Indiranagar');
    expect(screen.getByTestId('pod-pending-category')).toHaveTextContent('Music');
    expect(screen.getByTestId('pod-pending-status')).toHaveTextContent('Awaiting venue approval');

    expect(screen.getByTestId('venue-pending-badge')).toHaveTextContent('Pending Approval');
    expect(screen.getByTestId('venue-pending-contact')).toHaveTextContent('Asha Rao');
    expect(screen.getByTestId('venue-pending-map')).toHaveAttribute(
      'href',
      expect.stringContaining('query=12.9%2C77.6'),
    );

    expect(screen.getByTestId('club-admin-card')).toHaveTextContent(
      'Need Help? Contact the Club Admin',
    );
    expect(screen.getByTestId('club-admin-call')).toHaveAttribute('href', 'tel:+91 90000 11111');
    expect(screen.getByTestId('club-admin-message')).toHaveAttribute(
      'href',
      'https://wa.me/919000011111',
    );
    expect(screen.getByTestId('club-admin-email-action')).toHaveAttribute(
      'href',
      'mailto:admin@duncit.test',
    );
  });

  // A free pod earns its host nothing: it reads "Free pod", never ₹0 or a loss.
  it('says "Free pod" instead of an earnings figure for a free pod', async () => {
    renderPage([viewMock({ ...view, pod: { ...view.pod, pod_type: 'FREE' }, expected_earnings: -300 })]);
    const earnings = await screen.findByTestId('pod-pending-earnings');
    expect(earnings).toHaveTextContent('Free pod');
    expect(earnings).not.toHaveTextContent('₹');
    expect(earnings).not.toHaveTextContent('300');
  });

  it('omits the venue and club-admin cards when the pod has neither', async () => {
    renderPage([viewMock({ ...view, venue: null, club_admin: null })]);
    expect(await screen.findByTestId('pod-pending-summary')).toBeInTheDocument();
    expect(screen.queryByTestId('venue-pending-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('club-admin-card')).not.toBeInTheDocument();
  });

  it('offers another venue after an auto-cancel, and re-reads once the new request is sent', async () => {
    const cancelled = {
      ...view,
      pod: { ...view.pod, venue_approval_status: 'DECLINED' },
      request_update: requestUpdate('EXPIRED'),
    };
    const again = { ...view, request_update: null };
    renderPage([viewMock(cancelled), viewMock(again)]);

    expect(await screen.findByTestId('host-request-actions')).toHaveTextContent('v1 EXPIRED');
    expect(screen.getByText('Your request was cancelled automatically.')).toBeInTheDocument();
    expect(screen.getByTestId('pod-pending-status')).toHaveTextContent('Cancelled: time ran out');
    expect(screen.getByTestId('venue-pending-badge')).toHaveTextContent('Timed out');

    fireEvent.click(screen.getByTestId('host-request-actions'));
    expect(await screen.findByText('Your Pod will go live once the venue accepts your slot request.')).toBeInTheDocument();
    expect(screen.queryByTestId('host-request-actions')).not.toBeInTheDocument();
  });

  it('offers another venue beside a counter, and after a refusal recorded before updates', async () => {
    const first = renderPage([viewMock({ ...view, request_update: requestUpdate('COUNTERED') })]);
    expect(await screen.findByTestId('host-request-actions')).toHaveTextContent('v1 COUNTERED');
    expect(screen.getByText('The venue sent a counter offer.')).toBeInTheDocument();
    first.unmount();

    renderPage([viewMock({ ...view, pod: { ...view.pod, venue_approval_status: 'DECLINED' } })]);
    expect(await screen.findByTestId('host-request-actions')).toHaveTextContent('v1 none');
  });

  it('shows the query error message', async () => {
    renderPage([viewMock(null, new Error('Forbidden'))]);
    expect(await screen.findByTestId('pod-pending-error')).toHaveTextContent('Forbidden');
  });

  // No slot is asked of an external venue, so the page is not headed as a slot request.
  it('is headed "Venue review" at an external venue', async () => {
    const host_venue = {
      __typename: 'PodHostVenue',
      name: 'Chai Courtyard',
      address: '7 Vibhuti Khand',
      landmark: '',
      google_place_id: null,
      image_urls: [],
      review_status: 'PENDING' as const,
      rejection_reason: null,
      closed: false,
    };
    renderPage([viewMock({ ...view, venue: null, pod: { ...view.pod, host_venue } })]);
    expect(await screen.findByTestId('own-venue-review')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Venue review' })).toBeInTheDocument();
    expect(screen.getByTestId('pod-pending-status')).toHaveTextContent('With Duncit for review');
  });

  it.each([
    ['REJECTED', 'Venue not approved'],
    // Once the venue is approved the card goes back to the pod's own status.
    ['APPROVED', 'Awaiting venue approval'],
  ] as const)('reads the status of a pod whose external venue is %s', async (review_status, status) => {
    const host_venue = {
      __typename: 'PodHostVenue',
      name: 'Chai Courtyard',
      address: '7 Vibhuti Khand',
      landmark: '',
      google_place_id: null,
      image_urls: [],
      review_status,
      rejection_reason: null,
      closed: false,
    };
    renderPage([viewMock({ ...view, venue: null, pod: { ...view.pod, host_venue } })]);
    expect(await screen.findByTestId('pod-pending-status')).toHaveTextContent(status);
  });
});
