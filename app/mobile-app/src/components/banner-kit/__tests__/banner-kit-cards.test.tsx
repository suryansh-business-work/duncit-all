import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { BannerKitCard } from '@/components/banner-kit/BannerKitCard';
import { PodBannersCard } from '@/components/banner-kit/PodBannersCard';
import { TableFilterOp, TableSortDir } from '@/generated/graphql/graphql';
import {
  BannerPodsDocument,
  GeneratePodBannersDocument,
  OwnerHostBannerKitDocument,
  OwnerVenueBannerKitDocument,
  UpdateHostBannerKitDocument,
  UpdateVenueBannerKitDocument,
} from '@/graphql/banner-kit';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
// The upload field is its own unit; nothing here uploads.
jest.mock('@/components/create-pod/MediaUploadField', () => ({ MediaUploadField: () => null }));
const mockRequest = graphqlRequest as jest.Mock;

const bannerKit = {
  logo_url: '',
  instagram_handle: 'loft',
  collab_opt_in: true,
  photos: [],
  event_photos: [],
  tagline: 'Rooftop nights',
  bio: '',
  brand_color: '',
  suggested_photos: [],
};

/** Answers each document from `answers`; a function answer may throw. */
function serve(answers: Map<unknown, (vars: unknown) => unknown>) {
  mockRequest.mockImplementation(async (doc: unknown, vars: unknown) => {
    const answer = answers.get(doc);
    if (!answer) throw new Error('unexpected request');
    return answer(vars);
  });
}

beforeEach(() => mockRequest.mockReset());

describe('BannerKitCard', () => {
  it("reads the picked venue's kit and saves it to that venue, then re-reads it", async () => {
    serve(
      new Map<unknown, (vars: unknown) => unknown>([
        [
          OwnerVenueBannerKitDocument,
          () => ({ myVenue: { id: 'v1', name: 'The Loft', banner_kit: bannerKit } }),
        ],
        [UpdateVenueBannerKitDocument, () => ({ updateVenueBannerKit: { id: 'v1' } })],
      ]),
    );
    renderWithProviders(<BannerKitCard entity="VENUE" venueId="v1" />);
    expect(screen.getByTestId('banner-kit-loading')).toBeTruthy();
    expect(await screen.findByTestId('banner-kit-form')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      OwnerVenueBannerKitDocument,
      { venue_id: 'v1' },
      { auth: true },
    );
    fireEvent.press(screen.getByTestId('banner-kit-save'));
    expect(await screen.findByTestId('banner-kit-saved')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      UpdateVenueBannerKitDocument,
      {
        venue_id: 'v1',
        input: expect.objectContaining({ tagline: 'Rooftop nights', collab_opt_in: true }),
      },
      { auth: true },
    );
    expect(
      mockRequest.mock.calls.filter(([doc]) => doc === OwnerVenueBannerKitDocument),
    ).toHaveLength(2);
  });

  it("reads the host's own kit and saves it under their host id, with past event photos", async () => {
    serve(
      new Map<unknown, (vars: unknown) => unknown>([
        [
          OwnerHostBannerKitDocument,
          () => ({ myHost: { id: 'h1', name: 'Asha', banner_kit: bannerKit } }),
        ],
        [UpdateHostBannerKitDocument, () => ({ updateHostBannerKit: { id: 'h1' } })],
      ]),
    );
    renderWithProviders(<BannerKitCard entity="HOST" />);
    expect(await screen.findByTestId('banner-kit-event_photos')).toBeTruthy();
    fireEvent.press(screen.getByTestId('banner-kit-save'));
    expect(await screen.findByTestId('banner-kit-saved')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      UpdateHostBannerKitDocument,
      { host_id: 'h1', input: expect.objectContaining({ instagram_handle: 'loft' }) },
      { auth: true },
    );
  });

  it('shows a refused save on the form', async () => {
    serve(
      new Map<unknown, (vars: unknown) => unknown>([
        [
          OwnerHostBannerKitDocument,
          () => ({ myHost: { id: 'h1', name: 'Asha', banner_kit: bannerKit } }),
        ],
        [
          UpdateHostBannerKitDocument,
          () => {
            throw new Error('Only the host can save this kit');
          },
        ],
      ]),
    );
    renderWithProviders(<BannerKitCard entity="HOST" />);
    fireEvent.press(await screen.findByTestId('banner-kit-save'));
    expect(await screen.findByTestId('banner-kit-error')).toHaveTextContent(
      'Only the host can save this kit',
    );
  });

  it('says a failed read, and Try again reads it again', async () => {
    mockRequest.mockRejectedValueOnce(new Error('Network down'));
    mockRequest.mockResolvedValueOnce({
      myHost: { id: 'h1', name: 'Asha', banner_kit: bannerKit },
    });
    renderWithProviders(<BannerKitCard entity="HOST" />);
    expect(await screen.findByTestId('banner-kit-load-error')).toHaveTextContent('Network down');
    fireEvent.press(screen.getByTestId('banner-kit-load-error-retry'));
    expect(await screen.findByTestId('banner-kit-form')).toBeTruthy();
    expect(screen.queryByTestId('banner-kit-load-error')).toBeNull();
  });

  it('says so when the host has no profile yet', async () => {
    mockRequest.mockResolvedValue({ myHost: null });
    renderWithProviders(<BannerKitCard entity="HOST" />);
    expect(await screen.findByTestId('banner-kit-not-found')).toBeTruthy();
  });

  it('says so when there is no record to show', async () => {
    mockRequest.mockResolvedValue({ myVenue: null });
    renderWithProviders(<BannerKitCard entity="VENUE" venueId="gone" />);
    expect(await screen.findByTestId('banner-kit-not-found')).toBeTruthy();
    expect(screen.queryByTestId('banner-kit-form')).toBeNull();
  });
});

const pod = { id: 'p1', pod_title: 'Sunset yoga', pod_date_time: '2026-12-10T12:30:00.000Z' };
const slides = [
  { url: 'https://img/s1.png', kind: 'COVER' },
  { url: 'https://img/s2.png', kind: 'HOST' },
];

describe('PodBannersCard', () => {
  it("asks for the partner's next pods, soonest first, filtered to them", async () => {
    mockRequest.mockResolvedValue({ podsTable: { rows: [pod] } });
    renderWithProviders(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    expect(screen.getByTestId('pod-banners-loading')).toBeTruthy();
    expect(await screen.findByText('Sunset yoga')).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledWith(
      BannerPodsDocument,
      {
        query: {
          page: 1,
          page_size: 25,
          sort_by: 'pod_date_time',
          sort_dir: TableSortDir.Asc,
          filters: [{ field: 'venue_id', op: TableFilterOp.Eq, value: 'v1' }],
        },
      },
      { auth: true },
    );
  });

  it('waits without asking until the filter has a value', () => {
    renderWithProviders(<PodBannersCard filter={{ field: 'host_user_id', value: '' }} />);
    expect(screen.getByTestId('pod-banners-loading')).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });

  it('says there are no upcoming pods', async () => {
    mockRequest.mockResolvedValue({ podsTable: { rows: [] } });
    renderWithProviders(<PodBannersCard filter={{ field: 'host_user_id', value: 'u1' }} />);
    expect(await screen.findByTestId('pod-banners-empty')).toHaveTextContent(
      'No upcoming pods yet.',
    );
  });

  it('says a failed read, and Try again reads it again', async () => {
    mockRequest.mockRejectedValueOnce(new Error('Server busy'));
    mockRequest.mockResolvedValueOnce({ podsTable: { rows: [pod] } });
    renderWithProviders(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    expect(await screen.findByTestId('pod-banners-load-error')).toHaveTextContent('Server busy');
    fireEvent.press(screen.getByTestId('pod-banners-load-error-retry'));
    expect(await screen.findByText('Sunset yoga')).toBeTruthy();
  });

  it('makes the banners, lists each slide to download, and offers to make them again', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    serve(
      new Map<unknown, (vars: unknown) => unknown>([
        [BannerPodsDocument, () => ({ podsTable: { rows: [pod] } })],
        [
          GeneratePodBannersDocument,
          () => ({ generatePodBanners: { run_id: 'r1', style: 'BOLD', slides } }),
        ],
      ]),
    );
    renderWithProviders(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    fireEvent.press(await screen.findByTestId('pod-banners-make-p1'));
    expect(await screen.findByTestId('pod-banners-made-p1')).toHaveTextContent(/Banners ready/);
    expect(mockRequest).toHaveBeenCalledWith(
      GeneratePodBannersDocument,
      { pod_id: 'p1' },
      { auth: true },
    );
    expect(screen.getByTestId('pod-banners-made-p1')).toHaveTextContent('Banners ready · 2 slides');
    expect(screen.getByText('Slide 2')).toBeTruthy();
    expect(screen.getByLabelText('Slide 1 of Sunset yoga')).toBeTruthy();
    expect(screen.getByTestId('pod-banners-make-p1')).toHaveProp('aria-label', 'Make again');
    fireEvent.press(screen.getByTestId('pod-banners-download-p1-1'));
    expect(open).toHaveBeenCalledWith('https://img/s2.png');
    open.mockRestore();
  });

  it("shows a failed make on that pod's row", async () => {
    serve(
      new Map<unknown, (vars: unknown) => unknown>([
        [BannerPodsDocument, () => ({ podsTable: { rows: [pod] } })],
        [
          GeneratePodBannersDocument,
          () => {
            throw new Error('Add a banner kit first');
          },
        ],
      ]),
    );
    renderWithProviders(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    fireEvent.press(await screen.findByTestId('pod-banners-make-p1'));
    expect(await screen.findByTestId('pod-banners-error-p1')).toHaveTextContent(
      'Add a banner kit first',
    );
    expect(screen.queryByTestId('pod-banners-made-p1')).toBeNull();
    expect(screen.getByTestId('pod-banners-make-p1')).toHaveProp('aria-label', 'Make banners');
  });
});
