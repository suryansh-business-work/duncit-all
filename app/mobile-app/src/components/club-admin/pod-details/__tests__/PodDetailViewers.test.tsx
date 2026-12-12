import { act, fireEvent, screen } from '@testing-library/react-native';

import { ClubAdminPodViewersDocument } from '@/graphql/club-pod-details';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';
import { PodDetailViewers } from '../PodDetailViewers';

jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string, options?: { vars?: Record<string, string | number> }) =>
    options?.vars ? `${key}|${Object.values(options.vars).join(',')}` : key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (value: string) => `at ${value}` }),
}));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const request = jest.mocked(graphqlRequest) as unknown as jest.Mock;

const row = (patch: Record<string, unknown> = {}) => ({
  user_id: 'u1',
  name: 'Asha',
  username: 'asha',
  photo: null,
  anonymous: false,
  views: 3,
  last_viewed_at: '2026-12-10T09:30:00Z',
  ...patch,
});

const page = (patch: Record<string, unknown> = {}) => ({
  total_views: 9,
  anonymous_views: 4,
  untracked_views: 2,
  viewers: 2,
  total_rows: 3,
  page: 1,
  page_size: 25,
  rows: [row(), row({ user_id: null, name: null, username: null, anonymous: true, views: 4 })],
  ...patch,
});

const flush = () => act(async () => {});

beforeEach(() => jest.clearAllMocks());

describe('PodDetailViewers', () => {
  it('reads who viewed this pod through the club-scoped query and names each row', async () => {
    request.mockResolvedValue({ clubAdminPodViewers: page({ total_rows: 2 }) });
    renderWithProviders(<PodDetailViewers podId="p1" views={9} />);
    expect(screen.getByTestId('club-pod-detail-viewers-loading')).toBeOnTheScreen();
    await flush();

    expect(request).toHaveBeenCalledWith(
      ClubAdminPodViewersDocument,
      { pod_doc_id: 'p1', page: 1, page_size: 25 },
      { auth: true },
    );
    expect(screen.getByTestId('club-pod-detail-viewers-summary')).toHaveTextContent(
      'podDetailsPanel.podViewers.totalViews|9 · podDetailsPanel.podViewers.signedIn|2 · podDetailsPanel.podViewers.anonymousViews|4 · podDetailsPanel.podViewers.untracked|2',
    );
    expect(screen.getByTestId('club-pod-detail-viewer-u1')).toHaveTextContent(
      'Asha' +
        'podDetailsPanel.podViewers.viewedTimes|3 · podDetailsPanel.podViewers.lastViewed|at 2026-12-10T09:30:00Z',
    );
    expect(screen.getByTestId('club-pod-detail-viewer-anonymous')).toHaveTextContent(
      /podDetailsPanel\.podViewers\.anonymous/,
    );
    expect(screen.getByTestId('club-pod-detail-viewers-badge')).toHaveTextContent('2');
    // Every row is on screen: nothing more to load.
    expect(screen.queryByTestId('club-pod-detail-viewers-more')).toBeNull();
  });

  it('leaves the earlier-views count out when every view is accounted for', async () => {
    request.mockResolvedValue({ clubAdminPodViewers: page({ untracked_views: 0, total_rows: 2 }) });
    renderWithProviders(<PodDetailViewers podId="p1" views={9} />);
    await flush();
    expect(screen.getByTestId('club-pod-detail-viewers-summary')).not.toHaveTextContent(
      /untracked/,
    );
  });

  it('loads the next page under the first, and offers no more once every row is on screen', async () => {
    request.mockResolvedValueOnce({ clubAdminPodViewers: page() }).mockResolvedValueOnce({
      clubAdminPodViewers: page({ page: 2, rows: [row({ user_id: 'u3', name: 'Bo' })] }),
    });
    renderWithProviders(<PodDetailViewers podId="p1" views={9} />);
    await flush();

    fireEvent.press(screen.getByTestId('club-pod-detail-viewers-more'));
    await flush();
    expect(request).toHaveBeenLastCalledWith(
      ClubAdminPodViewersDocument,
      { pod_doc_id: 'p1', page: 2, page_size: 25 },
      { auth: true },
    );
    expect(screen.getByTestId('club-pod-detail-viewer-u1')).toBeOnTheScreen();
    expect(screen.getByTestId('club-pod-detail-viewer-u3')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-pod-detail-viewers-more')).toBeNull();
  });

  it('says so when the next page fails, keeping the rows already shown', async () => {
    request
      .mockResolvedValueOnce({ clubAdminPodViewers: page() })
      .mockRejectedValueOnce(new Error('offline'));
    renderWithProviders(<PodDetailViewers podId="p1" views={9} />);
    await flush();

    fireEvent.press(screen.getByTestId('club-pod-detail-viewers-more'));
    await flush();
    expect(screen.getByTestId('club-pod-detail-viewers-error')).toBeOnTheScreen();
    expect(screen.getByTestId('club-pod-detail-viewer-u1')).toBeOnTheScreen();
  });

  it('shows the failure with a retry, never an empty list', async () => {
    request
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce({ clubAdminPodViewers: page({ total_rows: 2 }) });
    renderWithProviders(<PodDetailViewers podId="p1" views={9} />);
    await flush();
    expect(screen.getByTestId('club-pod-detail-viewers-error')).toBeOnTheScreen();
    expect(screen.queryByTestId('club-pod-detail-viewers-empty')).toBeNull();

    fireEvent.press(screen.getByTestId('club-pod-detail-viewers-error-retry'));
    await flush();
    expect(screen.getByTestId('club-pod-detail-viewer-u1')).toBeOnTheScreen();
  });

  it('says nobody is on record yet when the views predate recording', async () => {
    request.mockResolvedValue({
      clubAdminPodViewers: page({
        viewers: 0,
        anonymous_views: 0,
        untracked_views: 9,
        total_rows: 0,
        rows: [],
      }),
    });
    renderWithProviders(<PodDetailViewers podId="p1" views={9} />);
    await flush();
    expect(screen.getByTestId('club-pod-detail-viewers-empty')).toHaveTextContent(
      'podDetailsPanel.podViewers.empty',
    );
  });

  it('draws nothing and asks nothing for a pod nobody has opened', async () => {
    renderWithProviders(<PodDetailViewers podId="p1" views={0} />);
    await flush();
    expect(screen.queryByTestId('club-pod-detail-viewers')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});
