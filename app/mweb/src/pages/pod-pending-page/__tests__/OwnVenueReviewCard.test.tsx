import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import type { MockedResponse } from '@apollo/client/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import OwnVenueReviewCard from '../OwnVenueReviewCard';
import { HOST_RESUBMIT_OWN_VENUE, type PodPendingHostVenue } from '../queries';

const h = vi.hoisted(() => ({ search: true }));

vi.mock('../../create-pod-page/create-pod/own-venue/useHostVenueOptions', () => ({
  useHostVenueOptions: () => ({ google_search_enabled: h.search, max_images: 5 }),
}));
vi.mock('../../create-pod-page/create-pod/own-venue/SavedVenuePicker', () => ({
  default: ({ picked, onPick }: { picked: string; onPick: (venue: object) => void }) => (
    <button
      type="button"
      data-testid="saved"
      onClick={() =>
        onPick({
          id: 'gp9',
          name: 'Lake House',
          address: '',
          landmark: '',
          google_place_id: 'gp9',
          image_urls: [],
          review_status: 'APPROVED',
        })
      }
    >
      {picked}
    </button>
  ),
}));
vi.mock('../../create-pod-page/create-pod/own-venue/OwnVenuePlaceSearch', () => ({
  default: ({ onPick }: { onPick: (id: string, typed: string) => void }) => (
    <button type="button" data-testid="search" onClick={() => onPick('gp2', 'lake hou')}>
      search
    </button>
  ),
}));
vi.mock('../../create-pod-page/create-pod/own-venue/OwnVenuePlacePreview', () => ({
  default: ({ placeId, onRemove }: { placeId: string; onRemove: () => void }) => (
    <button type="button" data-testid="preview" onClick={onRemove}>
      {placeId}
    </button>
  ),
}));
vi.mock('../../create-pod-page/create-pod/fields/MediaUrlsField', () => ({
  default: ({ value, onChange }: { value: string; onChange: (text: string) => void }) => (
    <button type="button" data-testid="photos" onClick={() => onChange('https://img/new.jpg')}>
      {value}
    </button>
  ),
}));
vi.mock('../../../components/host-request-toast/HostQuickResubmit', () => ({
  default: ({ note, onClose, onSent }: { note: string; onClose: () => void; onSent: () => void }) => (
    <div data-testid="quick">
      {note}
      <button type="button" data-testid="quick-close" onClick={onClose}>
        close
      </button>
      <button type="button" data-testid="quick-sent" onClick={onSent}>
        sent
      </button>
    </div>
  ),
}));

const venue: PodPendingHostVenue = {
  name: 'Chai Courtyard',
  address: '7 Vibhuti Khand',
  landmark: '',
  google_place_id: null,
  image_urls: [],
  review_status: 'REJECTED',
  rejection_reason: 'No photos of the place',
  closed: false,
};

const resubmit = (host_venue: object, error?: Error): MockedResponse => ({
  request: { query: HOST_RESUBMIT_OWN_VENUE, variables: { pod_doc_id: 'p1', input: { host_venue } } },
  ...(error ? { error } : { result: { data: { hostResubmitPod: { __typename: 'Pod', id: 'p1' } } } }),
});

const onSent = vi.fn();
const renderCard = (over: Partial<PodPendingHostVenue> = {}, mocks: MockedResponse[] = []) =>
  render(
    <MockedProvider mocks={mocks}>
      <OwnVenueReviewCard podId="p1" venue={{ ...venue, ...over }} onSent={onSent} />
    </MockedProvider>,
  );

afterEach(() => {
  onSent.mockReset();
  h.search = true;
});

describe('the external venue review card', () => {
  it('gives the reason and both ways on once rejected', () => {
    renderCard();
    expect(screen.getByTestId('own-venue-reason')).toHaveTextContent('No photos of the place');
    expect(screen.getByTestId('own-venue-fix')).toBeInTheDocument();
    expect(screen.getByTestId('own-venue-use-duncit')).toBeInTheDocument();
  });

  it.each([
    { review_status: 'PENDING' as const, closed: false },
    { review_status: 'APPROVED' as const, closed: false },
    { review_status: 'REJECTED' as const, closed: true },
  ])('offers nothing to resend when $review_status and closed is $closed', (over) => {
    renderCard(over);
    expect(screen.getByTestId('own-venue-review')).toBeInTheDocument();
    expect(screen.queryByTestId('own-venue-fix')).not.toBeInTheDocument();
  });

  it('moves the pod to a Duncit venue through the quick resend', () => {
    renderCard();
    fireEvent.click(screen.getByTestId('own-venue-use-duncit'));
    fireEvent.click(screen.getByTestId('quick-close'));
    expect(screen.queryByTestId('quick')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('own-venue-use-duncit'));
    fireEvent.click(screen.getByTestId('quick-sent'));
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it('resends the venue with the new photo', async () => {
    renderCard({}, [
      resubmit({
        name: 'Chai Courtyard',
        address: '7 Vibhuti Khand',
        landmark: '',
        google_place_id: null,
        image_urls: ['https://img/new.jpg'],
      }),
    ]);
    fireEvent.click(screen.getByTestId('own-venue-fix'));
    fireEvent.click(screen.getByTestId('photos'));
    fireEvent.click(screen.getByTestId('own-venue-fix-send'));
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
  });

  it('fills from a saved venue, and from a Google pick keeps the typed name', async () => {
    renderCard({}, [
      resubmit({ name: 'Lake House', address: '', landmark: '', google_place_id: 'gp2', image_urls: [] }),
    ]);
    fireEvent.click(screen.getByTestId('own-venue-fix'));
    fireEvent.click(screen.getByTestId('saved'));
    expect(screen.getByTestId('saved')).toHaveTextContent('gp9');
    expect(screen.getByTestId('preview')).toHaveTextContent('gp9');
    fireEvent.click(screen.getByTestId('preview'));
    expect(screen.queryByTestId('preview')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('search'));
    expect(screen.getByTestId('preview')).toHaveTextContent('gp2');
    fireEvent.click(screen.getByTestId('own-venue-fix-send'));
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
  });

  it('shows what the server refused, and closes on cancel', async () => {
    h.search = false;
    renderCard({}, [
      resubmit(
        { name: 'Chai Courtyard', address: '7 Vibhuti Khand', landmark: '', google_place_id: null, image_urls: [] },
        new Error('This pod can no longer be sent again.'),
      ),
    ]);
    fireEvent.click(screen.getByTestId('own-venue-fix'));
    expect(screen.queryByTestId('search')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('own-venue-fix-send'));
    expect(await screen.findByTestId('own-venue-fix-error')).toHaveTextContent('can no longer be sent again');
    expect(onSent).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('own-venue-fix-cancel'));
    await waitFor(() => expect(screen.queryByTestId('own-venue-fix-dialog')).not.toBeInTheDocument());
  });
});
