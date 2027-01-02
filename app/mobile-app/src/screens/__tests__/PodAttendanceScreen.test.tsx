import { fireEvent, screen } from '@testing-library/react-native';

import { PodAttendanceScreen } from '@/screens/PodAttendanceScreen';
import { renderWithProviders } from '@/utils/test-utils';

const mockNavigate = jest.fn();
let mockBoard: Record<string, unknown>;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
  useRoute: () => ({ params: { podId: 'p1' } }),
}));
jest.mock('@/hooks/useAttendanceBoard', () => ({ useAttendanceBoard: () => mockBoard }));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (iso: string) => iso }),
}));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/components/LoadingIndicator', () => ({ LoadingIndicator: mockStub('loading') }));
jest.mock('@/components/attendance/AttendanceOtpSheet', () => ({
  AttendanceOtpSheet: mockStub('otp-sheet'),
}));
jest.mock('@/components/attendance/ClubAdminMarkSheet', () => ({
  ClubAdminMarkSheet: mockStub('choice-sheet'),
}));
jest.mock('@/components/attendance/DirectMarkSheet', () => ({
  DirectMarkSheet: mockStub('direct-sheet'),
}));
jest.mock('@/components/attendance/ForceMarkSheet', () => ({
  ForceMarkSheet: mockStub('force-sheet'),
}));
jest.mock('@/components/host-manage/ticket-scan', () => ({
  TicketScanDialog: mockStub('scanner'),
}));
jest.mock('@/screens/PodAttendanceScreen/AttendanceBoardBody', () => ({
  AttendanceBoardBody: mockStub('board-body'),
}));

function mockStub(testID: string) {
  return (props: object) =>
    jest
      .requireActual('react')
      .createElement(jest.requireActual('react-native').View, { ...props, testID });
}

const data = { pod_id: 'p1', pod_title: 'Badminton', rows: [], can_mark: true };
const mount = (over: Record<string, unknown>) => {
  mockBoard = {
    board: data,
    isLoading: false,
    error: '',
    busyId: '',
    refetch: jest.fn(),
    startMark: jest.fn(),
    ...over,
  };
  renderWithProviders(<PodAttendanceScreen />);
};

beforeEach(() => mockNavigate.mockReset());

describe('PodAttendanceScreen', () => {
  it('waits while the roster loads', () => {
    mount({ isLoading: true, board: null });
    expect(screen.getByTestId('loading')).toBeOnTheScreen();
    expect(screen.queryByTestId('board-body')).toBeNull();
  });

  it('shows the failure and reads again on retry', () => {
    mount({ board: null, error: 'Roster unavailable' });
    expect(screen.getByText('Roster unavailable')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('attendance-retry'));
    expect(mockBoard.refetch).toHaveBeenCalledTimes(1);
  });

  it('offers marking only when the server allows it', () => {
    mount({});
    expect(screen.getByTestId('board-body').props.onMark).toBe(mockBoard.startMark);
    mount({ board: { ...data, can_mark: false } });
    expect(screen.getByTestId('board-body').props.onMark).toBeUndefined();
  });

  it('opens the scanner for this pod and re-reads the roster when it closes', () => {
    mount({});
    expect(screen.getByTestId('scanner').props.pod).toBeNull();
    fireEvent(screen.getByTestId('board-body'), 'scan');
    expect(screen.getByTestId('scanner').props.pod).toEqual({ id: 'p1', pod_title: 'Badminton' });
    fireEvent(screen.getByTestId('scanner'), 'close');
    expect(screen.getByTestId('scanner').props.pod).toBeNull();
    expect(mockBoard.refetch).toHaveBeenCalledTimes(1);
  });

  it("opens a scanned guest's profile", () => {
    mount({});
    fireEvent(screen.getByTestId('board-body'), 'scan');
    fireEvent(screen.getByTestId('scanner'), 'openProfile', 'u9');
    expect(mockNavigate).toHaveBeenCalledWith('PublicProfile', { userId: 'u9' });
  });
});
