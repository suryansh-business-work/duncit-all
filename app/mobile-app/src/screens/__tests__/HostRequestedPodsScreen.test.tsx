import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { HostRequestedPodsScreen } from '@/screens/HostRequestedPodsScreen';
import { HostPodCountsDocument } from '@/graphql/host-pods-pages';
import { graphqlRequest } from '@/services/graphql.client';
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
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/components/host-pods-pages/HostPodsRows', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View: V } = require('react-native');
  return {
    RequestedPodRow: ({ pod }: { pod: { id: string } }) => <V testID={`row-${pod.id}`} />,
  };
});
jest.mock('@/components/host-manage/HostPodsSection/useHostPodSheets', () => ({
  useHostPodSheets: () => ({
    openActions: jest.fn(),
    openPod: jest.fn(),
    notice: null,
    sheets: null,
  }),
}));

const mockedRequest = graphqlRequest as jest.Mock;

const answerWith = (rows: { id: string }[]) =>
  mockedRequest.mockImplementation((doc: unknown) =>
    Promise.resolve(
      doc === HostPodCountsDocument
        ? {
            upcoming: null,
            live: null,
            past: null,
            waiting: { total: rows.length },
            rejected: null,
            saved: null,
          }
        : { myHostPodsTable: { total: rows.length, page: 1, page_size: 20, rows } },
    ),
  );

beforeEach(() => jest.clearAllMocks());

describe('HostRequestedPodsScreen', () => {
  it('keeps Create a Pod under the requested list', async () => {
    answerWith([{ id: 'w1' }]);
    renderWithProviders(<HostRequestedPodsScreen />);
    await waitFor(() => expect(screen.getByTestId('row-w1')).toBeOnTheScreen());
    fireEvent.press(screen.getByTestId('host-requested-pods-screen-create'));
    expect(mockNavigate).toHaveBeenCalledWith('CreatePod');
  });

  it('does not offer it twice when nothing is waiting', async () => {
    answerWith([]);
    renderWithProviders(<HostRequestedPodsScreen />);
    await waitFor(() =>
      expect(screen.getByTestId('host-requested-pods-screen-empty')).toBeOnTheScreen(),
    );
    expect(screen.queryByTestId('host-requested-pods-screen-create')).toBeNull();
  });
});
