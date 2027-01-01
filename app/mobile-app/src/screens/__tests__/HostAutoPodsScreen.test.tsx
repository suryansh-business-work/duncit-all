import { fireEvent, screen } from '@testing-library/react-native';

import { useAutoPodScreen } from '@/hooks/useAutoPodScreen';
import { HostAutoPodsScreen } from '@/screens/HostAutoPodsScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@duncit/utils', () => ({
  ...jest.requireActual('@duncit/utils'),
  autoPodActionable: () => true,
  autoPodWithdrawable: () => false,
}));
jest.mock('@/hooks/useAutoPodScreen', () => ({ useAutoPodScreen: jest.fn() }));
jest.mock('@/hooks/useAutoPodEarnings', () => ({
  useAutoPodEarnings: () => ({
    row: null,
    open: jest.fn(),
    close: jest.fn(),
    record: jest.fn(),
    values: {},
  }),
}));
jest.mock('@/hooks/useLocations', () => ({
  useLocations: () => ({ selectedId: 'loc1', cityLabel: 'Pune' }),
}));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: unknown }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { View } = require('react-native');
    return <View>{children}</View>;
  },
}));
jest.mock('@/components/PullToRefresh', () => ({
  RefreshScrollView: ({ children }: { children: unknown }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { View } = require('react-native');
    return <View>{children}</View>;
  },
}));

const mockDismiss = jest.fn();
jest.mock('@/components/auto-pods', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text, View } = require('react-native');
  return {
    AutoPodLocationRow: () => <Text>location</Text>,
    AutoPodCategoryChips: () => <Text>categories</Text>,
    AutoPodQueue: (props: {
      rows: { id: string }[];
      renderAction: (row: { id: string }, dismiss: () => void) => unknown;
    }) => (
      <View>
        {props.rows.map((row) => (
          <View key={row.id}>{props.renderAction(row, mockDismiss)}</View>
        ))}
      </View>
    ),
    AutoPodWithdrawSheet: () => null,
    HostEarningsSheet: () => null,
    HostClaimSheet: (props: { row: { id: string } | null; onClose: () => void }) =>
      props.row ? (
        <View>
          <Text testID="offer-row">{props.row.id}</Text>
          <Pressable testID="offer-close" onPress={props.onClose} />
        </View>
      ) : null,
    autoPodEarningsRenderer: () => () => null,
  };
});

const screenMock = jest.mocked(useAutoPodScreen);

const mount = () => {
  screenMock.mockReturnValue({
    labels: { hostTitle: 'Host Auto Pods', assignMyselfCta: 'Assign Myself' },
    formatWhen: jest.fn(),
    formatMoney: jest.fn(),
    rows: [{ id: 'r1' }],
    isLoading: false,
    hasError: false,
    refetch: jest.fn(),
  } as unknown as ReturnType<typeof useAutoPodScreen>);
  renderWithProviders(<HostAutoPodsScreen />);
};

beforeEach(() => jest.clearAllMocks());

describe('HostAutoPodsScreen', () => {
  it('puts the card details away, then opens the assign sheet for that offer', () => {
    mount();
    expect(screen.queryByTestId('offer-row')).toBeNull();

    fireEvent.press(screen.getByTestId('auto-pod-assign-r1'));

    expect(mockDismiss).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('offer-row')).toHaveTextContent('r1');

    fireEvent.press(screen.getByTestId('offer-close'));
    expect(screen.queryByTestId('offer-row')).toBeNull();
  });
});
