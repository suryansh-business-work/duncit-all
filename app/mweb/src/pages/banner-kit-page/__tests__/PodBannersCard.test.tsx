import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logs } from '@duncit/logs';
import PodBannersCard from '../PodBannersCard';
import type { BannerPod } from '../queries';

interface QueryState {
  data?: unknown;
  loading: boolean;
  error?: Error;
  refetch: ReturnType<typeof vi.fn>;
}

const refetch = vi.fn();
const generate = vi.fn();
let listState: QueryState;
let generating = false;
let lastOptions: { skip?: boolean; variables?: unknown } = {};

vi.mock('@apollo/client/react', () => ({
  useQuery: (_doc: unknown, options: { skip?: boolean; variables?: unknown }) => {
    lastOptions = options;
    return listState;
  },
  useMutation: () => [generate, { loading: generating }],
}));

const PODS: BannerPod[] = [
  { id: 'p1', pod_title: 'Pottery night', pod_date_time: '2026-12-10T13:30:00.000Z' },
  { id: 'p2', pod_title: 'Board games', pod_date_time: '2026-12-12T13:30:00.000Z' },
];

const SLIDES = [
  { url: 'https://cdn/s1.png', kind: 'COVER' },
  { url: 'https://cdn/s2.png', kind: 'VENUE' },
];

beforeEach(() => {
  refetch.mockResolvedValue({});
  generating = false;
  listState = { data: { podsTable: { rows: PODS } }, loading: false, refetch };
});

afterEach(() => vi.clearAllMocks());

describe('PodBannersCard', () => {
  it('asks for the next 25 pods of the filter, soonest first', () => {
    render(<PodBannersCard filter={{ field: 'host_user_id', value: 'u1' }} />);
    expect(lastOptions).toMatchObject({
      skip: false,
      variables: {
        query: { page: 1, page_size: 25, sort_by: 'pod_date_time', sort_dir: 'asc', filters: [{ field: 'host_user_id', op: 'eq', value: 'u1' }] },
      },
    });
    expect(screen.getByTestId('pod-banners-card')).toBeInTheDocument();
    expect(within(screen.getByTestId('pod-banners-p1')).getByText('Pottery night')).toBeInTheDocument();
    expect(screen.getByTestId('pod-banners-p2')).toBeInTheDocument();
  });

  it('waits, without asking, until the filter has a value', () => {
    listState = { loading: false, refetch };
    render(<PodBannersCard filter={{ field: 'host_user_id', value: '' }} />);
    expect(lastOptions.skip).toBe(true);
    expect(screen.getByTestId('loader')).toBeInTheDocument();
    expect(screen.queryByTestId('pod-banners-empty')).not.toBeInTheDocument();
  });

  it('shows the loader on the first read', () => {
    listState = { loading: true, refetch };
    render(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    expect(screen.getByTestId('loader')).toBeInTheDocument();
  });

  it('shows a failed read with Try again', async () => {
    listState = { loading: false, error: new Error('Pods unavailable'), refetch };
    render(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    expect(screen.getByTestId('pod-banners-load-error')).toHaveTextContent('Pods unavailable');
    await act(async () => {
      fireEvent.click(screen.getByTestId('pod-banners-load-error-retry'));
    });
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('says when there are no upcoming pods', () => {
    listState = { data: { podsTable: { rows: [] } }, loading: false, refetch };
    render(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    expect(screen.getByTestId('pod-banners-empty')).toHaveTextContent('No upcoming pods yet.');
  });

  it('makes a pod’s banners and offers each slide to download', async () => {
    generate.mockResolvedValue({ data: { generatePodBanners: { run_id: 'run1', style: 'BOLD', slides: SLIDES } } });
    render(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    const make = screen.getByTestId('pod-banners-make-p1');
    expect(make).toHaveTextContent('Make banners');
    await act(async () => {
      fireEvent.click(make);
    });
    expect(generate).toHaveBeenCalledWith({ variables: { pod_id: 'p1' } });
    expect(screen.getByTestId('pod-banners-made-p1')).toHaveTextContent('Banners ready · 2 slides');
    const row = screen.getByTestId('pod-banners-p1');
    expect(within(row).getByRole('img', { name: 'Slide 1 of Pottery night' })).toHaveAttribute('src', 'https://cdn/s1.png');
    const download = within(row).getByRole('link', { name: 'Download slide 2' });
    expect(download).toHaveAttribute('href', 'https://cdn/s2.png');
    expect(download).toHaveAttribute('download');
    expect(download).toHaveTextContent('Slide 2');
    expect(make).toHaveTextContent('Make again');
    // The other pod is untouched.
    expect(screen.getByTestId('pod-banners-make-p2')).toHaveTextContent('Make banners');
  });

  it('shows no slides when the server answers with none', async () => {
    generate.mockResolvedValue({ data: undefined });
    render(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('pod-banners-make-p2'));
    });
    expect(screen.getByTestId('pod-banners-made-p2')).toBeInTheDocument();
    expect(within(screen.getByTestId('pod-banners-p2')).queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows a refused make in the server’s words and logs it', async () => {
    const error = new Error('Add a banner kit first');
    generate.mockRejectedValue(error);
    const warn = vi.spyOn(logs.mWeb, 'warn').mockImplementation(() => undefined);
    render(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    await act(async () => {
      fireEvent.click(screen.getByTestId('pod-banners-make-p1'));
    });
    expect(screen.getByTestId('pod-banners-error-p1')).toHaveTextContent('Add a banner kit first');
    expect(warn).toHaveBeenCalledWith('PodBannerRow', 'generatePodBanners', { error, pod_id: 'p1' });
  });

  it('keeps Make waiting while banners are being made', () => {
    generating = true;
    render(<PodBannersCard filter={{ field: 'venue_id', value: 'v1' }} />);
    expect(screen.getByTestId('pod-banners-make-p1')).toBeDisabled();
  });
});
