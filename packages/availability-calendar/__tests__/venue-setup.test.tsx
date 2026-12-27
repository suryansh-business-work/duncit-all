import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { GraphQLError } from 'graphql';
import { MockedProvider } from '@apollo/client/testing/react';
import type { VenueSetupProgressView } from '@duncit/utils';
import VenueSetupCard from '../src/setup/VenueSetupCard';
import VenueSetupProgress from '../src/setup/VenueSetupProgress';
import { MY_VENUES_SETUP } from '../src/setup/queries';

const PROGRESS: VenueSetupProgressView = {
  percent: 53,
  ready: false,
  sections: [
    { key: 'TYPE_CAPACITY', required: true, done: 2, total: 2, missing: [] },
    { key: 'AMENITIES', required: false, done: 1, total: 3, missing: ['FACILITIES', 'SECURITY'] },
    { key: 'FEES', required: true, done: 0, total: 1, missing: ['MIN_BUSINESS'] },
  ],
};

const venue = (id: string, setup_progress: VenueSetupProgressView | null) => ({
  __typename: 'Venue',
  id,
  setup_progress: setup_progress && {
    __typename: 'VenueSetupProgress',
    ...setup_progress,
    sections: setup_progress.sections.map((section) => ({ __typename: 'VenueSetupSection', ...section })),
  },
});

const mountCard = (answer: object, onOpen = vi.fn()) => {
  const asked = vi.fn(() => answer as never);
  render(
    <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={[{ request: { query: MY_VENUES_SETUP }, result: asked }]}>
      <VenueSetupCard venueId="v1" onOpen={onOpen} />
    </MockedProvider>,
  );
  return { asked, onOpen };
};

describe('VenueSetupProgress', () => {
  it('says how much is done and what each part still lacks', () => {
    render(<VenueSetupProgress progress={PROGRESS} />);
    expect(screen.getByRole('progressbar', { name: '53% done' })).toHaveAttribute('aria-valuenow', '53');
    expect(screen.getByText(/Fill the parts marked Needed/)).toBeInTheDocument();

    expect(screen.getByTestId('venue-setup-TYPE_CAPACITY')).toHaveTextContent('Type and capacityDone');
    const amenities = within(screen.getByTestId('venue-setup-AMENITIES'));
    expect(amenities.getByText('Not filled: Facilities, Security')).toBeInTheDocument();
    expect(amenities.getByText('Optional')).toBeInTheDocument();
    expect(within(screen.getByTestId('venue-setup-FEES')).getByText('Needed')).toBeInTheDocument();
    // The console only reads it: nothing to press.
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says so when only optional parts are left', () => {
    render(<VenueSetupProgress progress={{ ...PROGRESS, percent: 92, ready: true }} />);
    expect(screen.getByText(/Everything a booking needs is filled/)).toBeInTheDocument();
  });
});

describe('VenueSetupCard', () => {
  it('shows the picked venue’s checklist and opens the page that fills a part', async () => {
    const { onOpen } = mountCard({ data: { myVenues: [venue('v2', null), venue('v1', PROGRESS)] } });
    expect(await screen.findByRole('heading', { name: 'Venue setup' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Minimum business/ }));
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ portal: '/venues/fees', path: '/venues/fees' }));
  });

  it.each([
    ['the venue is fully set up', { data: { myVenues: [venue('v1', { ...PROGRESS, percent: 100, ready: true })] } }],
    ['the server gives no progress', { data: { myVenues: [venue('v1', null)] } }],
    ['the venue is not in the list', { data: { myVenues: [] } }],
    ['the answer is an error', { errors: [new GraphQLError('boom')] }],
  ])('shows nothing when %s', async (_name, answer) => {
    const { asked } = mountCard(answer);
    await waitFor(() => expect(asked).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId('venue-setup-card')).not.toBeInTheDocument();
  });
});
