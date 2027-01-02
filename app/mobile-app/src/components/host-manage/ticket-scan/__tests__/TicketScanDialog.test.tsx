import { act, fireEvent, screen } from '@testing-library/react-native';
import { Text } from 'tamagui';

import { renderWithProviders } from '@/utils/test-utils';

import { TicketScanDialog } from '../TicketScanDialog';

const mockRequest = jest.fn();
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useCameraPermissions: () => [{ granted: true }, jest.fn()],
    CameraView: (props: { onBarcodeScanned?: (e: { data: string }) => void }) => (
      <View testID="camera" {...props} />
    ),
  };
});

const pod = { id: 'p1', pod_title: 'Sunday run' };
const outcome = (over: object) => ({
  hostScanPodTicket: {
    ok: true,
    message: 'done',
    already_checked_in: false,
    requires_companions: false,
    companions_required: 0,
    companions: [],
    ticket: null,
    attendee: null,
    ...over,
  },
});

const scan = async (onScanned?: () => void) => {
  renderWithProviders(
    <TicketScanDialog
      pod={pod}
      onClose={jest.fn()}
      onOpenProfile={jest.fn()}
      onScanned={onScanned}
      details={<Text testID="extra">3 of 12 present</Text>}
    />,
  );
  await act(async () => {
    fireEvent(screen.getByTestId('camera'), 'barcodeScanned', { data: 'token-1' });
  });
};

beforeEach(() => mockRequest.mockReset());

it('draws what the caller passes above the scanner', async () => {
  mockRequest.mockResolvedValue(outcome({}));
  await scan();
  expect(screen.getByTestId('extra')).toHaveTextContent('3 of 12 present');
});

it('tells the caller once when a ticket is newly marked present', async () => {
  mockRequest.mockResolvedValue(outcome({}));
  const onScanned = jest.fn();
  await scan(onScanned);
  expect(onScanned).toHaveBeenCalledTimes(1);
});

it('does not tell the caller about a ticket that was already in', async () => {
  mockRequest.mockResolvedValue(outcome({ already_checked_in: true }));
  const onScanned = jest.fn();
  await scan(onScanned);
  expect(onScanned).not.toHaveBeenCalled();
});
