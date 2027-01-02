import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import BannerKitCard from '../BannerKitCard';
import {
  OWNER_HOST_BANNER_KIT,
  OWNER_VENUE_BANNER_KIT,
  UPDATE_HOST_BANNER_KIT,
  UPDATE_VENUE_BANNER_KIT,
  type BannerKitData,
} from '../queries';

interface QueryState {
  data?: unknown;
  loading: boolean;
  error?: Error;
  refetch: ReturnType<typeof vi.fn>;
}

const hostRefetch = vi.fn();
const venueRefetch = vi.fn();
const saveHost = vi.fn();
const saveVenue = vi.fn();
let hostState: QueryState;
let venueState: QueryState;
const queryOptions = new Map<unknown, { skip?: boolean; variables?: unknown }>();

vi.mock('@apollo/client/react', () => ({
  useQuery: (doc: unknown, options: { skip?: boolean; variables?: unknown }) => {
    queryOptions.set(doc, options);
    return doc === OWNER_HOST_BANNER_KIT ? hostState : venueState;
  },
  useMutation: (doc: unknown) => [doc === UPDATE_HOST_BANNER_KIT ? saveHost : saveVenue],
}));

const VALUES = { tagline: 'Saved line' };
vi.mock('../banner-kit-form', () => ({
  BannerKitForm: ({ name, kit, onSave }: { name: string; kit: BannerKitData; onSave: (values: unknown) => Promise<void> }) => (
    <div data-testid="form" data-name={name} data-tagline={kit.tagline}>
      <button
        type="button"
        onClick={() => {
          onSave(VALUES).then(
            () => document.body.setAttribute('data-save', 'ok'),
            (error: Error) => document.body.setAttribute('data-save', error.message),
          );
        }}
      >
        save
      </button>
    </div>
  ),
}));

const KIT = { tagline: 'Line', suggested_photos: [] } as unknown as BannerKitData;

beforeEach(() => {
  hostRefetch.mockResolvedValue({});
  venueRefetch.mockResolvedValue({});
  hostState = { data: { myHost: { id: 'h1', name: 'Asha', banner_kit: KIT } }, loading: false, refetch: hostRefetch };
  venueState = { data: { myVenue: { id: 'v1', name: 'Blue Tokai', banner_kit: KIT } }, loading: false, refetch: venueRefetch };
});

afterEach(() => {
  vi.clearAllMocks();
  queryOptions.clear();
  document.body.removeAttribute('data-save');
});

describe('BannerKitCard', () => {
  it('reads only the venue kit for a venue, for the picked venue', () => {
    render(<BannerKitCard entity="VENUE" venueId="v1" />);
    expect(queryOptions.get(OWNER_VENUE_BANNER_KIT)).toMatchObject({ skip: false, variables: { venue_id: 'v1' } });
    expect(queryOptions.get(OWNER_HOST_BANNER_KIT)).toMatchObject({ skip: true });
    expect(screen.getByTestId('banner-kit-card')).toBeInTheDocument();
    expect(screen.getByTestId('form')).toHaveAttribute('data-name', 'Blue Tokai');
  });

  it('reads only the host’s own kit for a host', () => {
    render(<BannerKitCard entity="HOST" />);
    expect(queryOptions.get(OWNER_HOST_BANNER_KIT)).toMatchObject({ skip: false });
    expect(queryOptions.get(OWNER_VENUE_BANNER_KIT)).toMatchObject({ skip: true, variables: { venue_id: '' } });
    expect(screen.getByTestId('form')).toHaveAttribute('data-name', 'Asha');
  });

  it('saves a venue kit against the venue, then re-reads it', async () => {
    saveVenue.mockResolvedValue({});
    render(<BannerKitCard entity="VENUE" venueId="v1" />);
    fireEvent.click(screen.getByText('save'));
    await waitFor(() => expect(document.body).toHaveAttribute('data-save', 'ok'));
    expect(saveVenue).toHaveBeenCalledWith({ variables: { venue_id: 'v1', input: VALUES } });
    expect(saveHost).not.toHaveBeenCalled();
    expect(venueRefetch).toHaveBeenCalledTimes(1);
  });

  it('saves a host kit against the host profile, then re-reads it', async () => {
    saveHost.mockResolvedValue({});
    render(<BannerKitCard entity="HOST" />);
    fireEvent.click(screen.getByText('save'));
    await waitFor(() => expect(document.body).toHaveAttribute('data-save', 'ok'));
    expect(saveHost).toHaveBeenCalledWith({ variables: { host_id: 'h1', input: VALUES } });
    expect(hostRefetch).toHaveBeenCalledTimes(1);
  });

  it('logs a refused save and hands the failure back to the form', async () => {
    const error = new Error('FORBIDDEN');
    saveVenue.mockRejectedValue(error);
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    render(<BannerKitCard entity="VENUE" venueId="v1" />);
    fireEvent.click(screen.getByText('save'));
    await waitFor(() => expect(document.body).toHaveAttribute('data-save', 'FORBIDDEN'));
    expect(warn).toHaveBeenCalledWith('BannerKitCard', 'save', { error, entity: 'VENUE', id: 'v1' });
    expect(venueRefetch).not.toHaveBeenCalled();
  });

  it('shows the loader on the first read', () => {
    venueState = { loading: true, refetch: venueRefetch };
    render(<BannerKitCard entity="VENUE" venueId="v1" />);
    expect(screen.getByTestId('loader')).toBeInTheDocument();
    expect(screen.queryByTestId('form')).not.toBeInTheDocument();
  });

  it('keeps the form while a re-read runs over data already on screen', () => {
    venueState = { ...venueState, loading: true };
    render(<BannerKitCard entity="VENUE" venueId="v1" />);
    expect(screen.getByTestId('form')).toBeInTheDocument();
  });

  it('shows a failed read in the server’s words, with Try again', async () => {
    venueState = { loading: false, error: new Error('Venue not found'), refetch: venueRefetch };
    render(<BannerKitCard entity="VENUE" venueId="v1" />);
    expect(screen.getByTestId('banner-kit-load-error')).toHaveTextContent('Venue not found');
    await act(async () => {
      fireEvent.click(screen.getByTestId('banner-kit-load-error-retry'));
    });
    expect(venueRefetch).toHaveBeenCalledTimes(1);
  });

  it('logs a retry that fails again', async () => {
    const error = new Error('still down');
    hostState = { loading: false, error: new Error('down'), refetch: vi.fn().mockRejectedValue(error) };
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    render(<BannerKitCard entity="HOST" />);
    fireEvent.click(screen.getByTestId('banner-kit-load-error-retry'));
    await waitFor(() => expect(warn).toHaveBeenCalledWith('LoadErrorAlert', 'retry', { error, testId: 'banner-kit-load-error' }));
  });

  it('says so when there is no record to edit', () => {
    hostState = { data: { myHost: null }, loading: false, refetch: hostRefetch };
    render(<BannerKitCard entity="HOST" />);
    expect(screen.getByTestId('banner-kit-not-found')).toBeInTheDocument();
  });
});
