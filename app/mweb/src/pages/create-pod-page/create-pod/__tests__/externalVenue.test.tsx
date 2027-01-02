/**
 * An external venue in Create Pod: what the host is told (rules and review
 * note), their past venues to fill it in one tap, and the venue's own fields.
 */
import '@testing-library/jest-dom/vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MockedProvider } from '@apollo/client/testing/react';
import { logs } from '@duncit/logs';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';

import OwnVenueFields from '../own-venue/OwnVenueFields';
import OwnVenueReviewNote from '../own-venue/OwnVenueReviewNote';
import OwnVenueRules from '../own-venue/OwnVenueRules';
import SavedVenuePicker from '../own-venue/SavedVenuePicker';
import { MY_HOST_VENUES } from '../own-venue/queries';
import { blankCreatePodForm, type CreatePodForm, type CreatePodFormValues } from '../create-pod.types';

vi.mock('../own-venue/useHostVenueOptions', () => ({
  useHostVenueOptions: () => ({ own_venue_commission_pct: 12, google_search_enabled: true, max_images: 6 }),
}));
vi.mock('../own-venue/OwnVenuePlaceSearch', () => ({
  default: ({ onPick }: { onPick: (id: string, typed: string) => void }) => (
    <>
      <button type="button" onClick={() => onPick('gp1', 'Chai')}>pick place</button>
      <button type="button" onClick={() => onPick('gp2', '')}>clear search</button>
    </>
  ),
}));
vi.mock('../own-venue/OwnVenuePlacePreview', () => ({
  default: ({ placeId, onRemove }: { placeId: string; onRemove: () => void }) => (
    <button type="button" onClick={onRemove}>{`unlink ${placeId}`}</button>
  ),
}));
vi.mock('../fields/MediaUrlsField', () => ({
  default: ({ onChange }: { onChange: (text: string) => void }) => (
    <button type="button" onClick={() => onChange('https://img.test/a.jpg')}>add photo</button>
  ),
}));

const saved = (id: string, extra: Record<string, unknown> = {}) => ({
  __typename: 'SavedHostVenue',
  id,
  name: `Venue ${id}`,
  address: `${id} Vipul Khand`,
  landmark: 'By the park',
  google_place_id: null,
  image_urls: [],
  review_status: 'APPROVED',
  ...extra,
});

const answer = (venues: unknown[]) => ({
  request: { query: MY_HOST_VENUES },
  result: { data: { myHostVenues: venues } },
});

let form: CreatePodForm;

function Harness({ values, show }: Readonly<{ values?: Partial<CreatePodFormValues>; show: 'fields' | 'note' }>) {
  form = useForm<CreatePodFormValues>({
    defaultValues: { ...blankCreatePodForm, pod_mode: 'PHYSICAL', venue_source: 'OWN', ...values },
  }) as UseFormReturn<CreatePodFormValues>;
  return show === 'fields' ? <OwnVenueFields form={form} /> : <OwnVenueReviewNote form={form} />;
}

const withMocks = (mocks: unknown[], ui: React.ReactElement) =>
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks as never}>
      {ui}
    </MockedProvider>,
  );

const nameBox = () => screen.getByRole('textbox', { name: /venue name/i });

describe('what the host is told', () => {
  it('says they deal with the venue, with the commission when it is known', () => {
    const { unmount } = render(<OwnVenueRules pct={12} />);
    const rules = screen.getByTestId('own-venue-warning');
    expect(rules).toHaveTextContent('Duncit has no involvement with this venue');
    expect(rules).toHaveTextContent('12% commission');
    unmount();
    render(<OwnVenueRules pct={null} />);
    expect(screen.getByTestId('own-venue-warning')).toHaveTextContent('No venue charge is taken.');
  });

  it('says it again on review, for an external venue only', () => {
    const { unmount } = render(<Harness show="note" />);
    expect(screen.getByTestId('own-venue-review-note')).toHaveTextContent('arrange everything with it yourself');
    unmount();
    render(<Harness values={{ venue_source: 'DUNCIT' }} show="note" />);
    expect(screen.queryByTestId('own-venue-review-note')).not.toBeInTheDocument();
  });
});

describe('SavedVenuePicker', () => {
  it('draws nothing for a host with no past venue', async () => {
    const { container } = withMocks([answer([])], <SavedVenuePicker picked="" onPick={vi.fn()} />);
    expect(screen.getByTestId('own-venue-saved-loading')).toBeInTheDocument();
    await vi.waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('says the list could not be loaded, and reads it again on Try again', async () => {
    const down = { request: { query: MY_HOST_VENUES }, error: new Error('down') };
    withMocks([down, down, answer([saved('a')])], <SavedVenuePicker picked="" onPick={vi.fn()} />);
    // A second failure keeps the way to ask again. It is waited for: a press while the
    // first retry is still out would be folded into that same request.
    const warn = vi.spyOn(logs.mWeb, 'warn');
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await vi.waitFor(() => expect(warn).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('own-venue-saved-a')).toBeInTheDocument();
  });

  it('lists three, then all, with how Duncit answered each', async () => {
    const onPick = vi.fn();
    withMocks(
      [
        answer([
          saved('a'),
          saved('b', { review_status: 'REJECTED', address: '', google_place_id: 'gp9' }),
          saved('c', { review_status: 'PENDING', address: '' }),
          saved('d'),
        ]),
      ],
      <SavedVenuePicker picked="a" onPick={onPick} />,
    );
    const first = await screen.findByTestId('own-venue-saved-a');
    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(first).toHaveTextContent('Approved last time');
    expect(screen.getByTestId('own-venue-saved-b')).toHaveTextContent('Linked to a Google Maps place');
    expect(screen.getByTestId('own-venue-saved-b')).toHaveTextContent('Not approved last time');
    expect(screen.getByTestId('own-venue-saved-c')).toHaveTextContent('In review');
    expect(screen.queryByTestId('own-venue-saved-d')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show all (4)' }));
    fireEvent.click(screen.getByTestId('own-venue-saved-d'));
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'd' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(screen.queryByTestId('own-venue-saved-d')).not.toBeInTheDocument();
  });
});

describe('OwnVenueFields', () => {
  it('fills the venue from a past one and folds the details until something is wrong', async () => {
    withMocks(
      [answer([saved('a', { image_urls: ['https://img.test/1.jpg'] })])],
      <Harness show="fields" />,
    );
    fireEvent.click(await screen.findByTestId('own-venue-saved-a'));
    expect(form.getValues('own_venue_name')).toBe('Venue a');
    expect(form.getValues('own_venue_address')).toBe('a Vipul Khand');
    expect(form.getValues('own_venue_landmark')).toBe('By the park');
    expect(form.getValues('own_venue_images')).toBe('https://img.test/1.jpg');
    const toggle = screen.getByTestId('own-venue-details-fold-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    act(() => form.setError('own_venue_name', { message: 'Enter the venue name' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  it('links a Google place, naming it in the host’s words, and unlinks it', () => {
    withMocks([answer([])], <Harness show="fields" />);
    fireEvent.click(screen.getByText('pick place'));
    expect(form.getValues('own_venue_place_id')).toBe('gp1');
    // The box holds the name, so its label has moved out of the way.
    expect(nameBox()).toHaveValue('Chai');
    fireEvent.click(screen.getByText('unlink gp1'));
    expect(form.getValues('own_venue_place_id')).toBe('');

    fireEvent.click(screen.getByText('clear search'));
    expect(form.getValues('own_venue_name')).toBe('Chai');
  });

  it('keeps what the host types and the photos they add', () => {
    withMocks([answer([])], <Harness values={{ own_venue_name: 'Mine' }} show="fields" />);
    fireEvent.click(screen.getByText('pick place'));
    expect(form.getValues('own_venue_name')).toBe('Mine');
    fireEvent.change(nameBox(), { target: { value: 'Rooftop' } });
    expect(form.getValues('own_venue_name')).toBe('Rooftop');
    fireEvent.click(screen.getByText('add photo'));
    expect(form.getValues('own_venue_images')).toBe('https://img.test/a.jpg');
  });
});
