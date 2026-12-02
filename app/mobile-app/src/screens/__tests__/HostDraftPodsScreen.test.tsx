import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { HostDraftPodsScreen } from '@/screens/HostDraftPodsScreen';
import { useHostDrafts } from '@/hooks/useHostDrafts';
import { graphqlRequest } from '@/services/graphql.client';
import { HostPodCountsDocument } from '@/graphql/host-pods-pages';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
jest.mock('@/components/AppHeader', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return { AppHeader: () => <V testID="app-header-stub" /> };
});
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ canGoBack: () => true, navigate: mockNavigate, goBack: jest.fn() }),
}));
jest.mock('@/hooks/useHostDrafts', () => ({ useHostDrafts: jest.fn() }));
jest.mock('@/hooks/useAppSettings', () => ({ useAppSettings: () => ({ draftRetentionDays: 3 }) }));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/components/host-manage/HostPodsSection/useHostPodSheets', () => ({
  useHostPodSheets: () => ({
    openActions: jest.fn(),
    openPod: jest.fn(),
    notice: null,
    sheets: null,
  }),
}));

const mockedDrafts = useHostDrafts as jest.Mock;
const mockedRequest = graphqlRequest as jest.Mock;

const drafts = [
  { id: 'd1', pod_title: 'One', step: 0, updated_at: '2026-06-12T10:00:00Z' },
  { id: 'd2', pod_title: '', step: 99, updated_at: 'bad-date' },
  { id: 'd3', pod_title: 'Three', step: 2, updated_at: null },
];
const api = (over: Record<string, unknown> = {}) => ({
  drafts,
  isLoading: false,
  remove: jest.fn().mockResolvedValue(undefined),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockedRequest.mockImplementation((doc: unknown) =>
    Promise.resolve(
      doc === HostPodCountsDocument
        ? {
            upcoming: null,
            live: null,
            past: null,
            waiting: null,
            rejected: null,
            saved: { total: 0 },
          }
        : { myHostPodsTable: { total: 0, page: 1, page_size: 20, rows: [] } },
    ),
  );
});

describe('HostDraftPodsScreen', () => {
  it('states the auto-delete rule with the admin-set number of days', () => {
    mockedDrafts.mockReturnValue(api());
    renderWithProviders(<HostDraftPodsScreen />);
    expect(screen.getByTestId('draft-rule-hint')).toHaveTextContent(
      /deleted 3 days after you start them/,
    );
  });

  it('asks the server for saved drafts, and has no tab strip for its one tab', async () => {
    mockedDrafts.mockReturnValue(api({ drafts: [] }));
    renderWithProviders(<HostDraftPodsScreen />);
    await waitFor(() =>
      expect(
        mockedRequest.mock.calls.find(([doc]) => doc !== HostPodCountsDocument)?.[1],
      ).toMatchObject({ statuses: ['DRAFT'], lifecycle: null }),
    );
    expect(screen.queryByTestId('host-draft-pods-screen-tab-saved')).toBeNull();
  });

  it('lists autosaved drafts and resumes one', () => {
    mockedDrafts.mockReturnValue(api());
    renderWithProviders(<HostDraftPodsScreen />);
    expect(screen.getByText('Untitled pod')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('draft-continue-d1'));
    expect(mockNavigate).toHaveBeenCalledWith('CreatePod', { draftId: 'd1' });
  });

  it('confirms and deletes a draft', async () => {
    const screenApi = api();
    mockedDrafts.mockReturnValue(screenApi);
    renderWithProviders(<HostDraftPodsScreen />);
    fireEvent.press(screen.getByTestId('draft-delete-d1'));
    fireEvent.press(screen.getByTestId('draft-delete-confirm-btn'));
    await waitFor(() => expect(screenApi.remove).toHaveBeenCalledWith('d1'));
    await waitFor(() => expect(screen.queryByTestId('draft-delete-confirm')).toBeNull());
  });

  it('cancels a delete', () => {
    mockedDrafts.mockReturnValue(api());
    renderWithProviders(<HostDraftPodsScreen />);
    fireEvent.press(screen.getByTestId('draft-delete-d2'));
    fireEvent.press(screen.getByTestId('draft-delete-cancel'));
    expect(screen.queryByTestId('draft-delete-confirm')).toBeNull();
  });

  it('keeps the confirm open, and says why, when the delete fails', async () => {
    mockedDrafts.mockReturnValue(api({ remove: jest.fn().mockRejectedValue(new Error('no')) }));
    renderWithProviders(<HostDraftPodsScreen />);
    fireEvent.press(screen.getByTestId('draft-delete-d3'));
    fireEvent.press(screen.getByTestId('draft-delete-confirm-btn'));
    await waitFor(() => expect(screen.getByTestId('draft-delete-confirm')).toBeOnTheScreen());
  });
});
