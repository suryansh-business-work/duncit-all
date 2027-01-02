import { fireEvent, screen } from '@testing-library/react-native';
import { mwebAttendanceLabels, splitAttendance, type PodAttendanceRow } from '@duncit/utils';

import { AttendanceBoardBody } from '@/screens/PodAttendanceScreen/AttendanceBoardBody';
import { renderWithProviders } from '@/utils/test-utils';

/** Echoes the key and its values back, so an assertion names what was rendered. */
const labels = mwebAttendanceLabels((key, options) =>
  [key, ...Object.values(options?.vars ?? {})].join(' '),
);

const row = (over: Partial<PodAttendanceRow> = {}): PodAttendanceRow => ({
  membership_id: 'm1',
  user_id: 'u1',
  ticket_id: 't1',
  ticket_code: 'TK1',
  name: 'Asha Rao',
  avatar_url: '',
  email: 'asha@duncit.com',
  phone_extension: '+91',
  phone_number: '9876543210',
  seats: 1,
  attended: false,
  attended_at: null,
  marked_method: null,
  marked_by_name: '',
  verified_phone: '',
  companions: [],
  companions_required: 0,
  ...over,
});

const marked = row({
  membership_id: 'm2',
  name: 'Vikram S',
  attended: true,
  attended_at: '2026-08-30T12:40:00.000Z',
  marked_method: 'HOST_SCAN',
});

type Board = Parameters<typeof AttendanceBoardBody>[0]['data'];

const board = (over: Partial<Board> = {}): Board =>
  ({
    pod_id: 'p1',
    pod_title: 'Sunday Badminton',
    pod_mode: 'PHYSICAL',
    pod_type: 'PAID',
    viewer: 'HOST',
    lock: 'OPEN',
    can_mark: true,
    complete_deadline: '2026-08-31T14:00:00.000Z',
    complete_timeout_hours: 24,
    marked_count: 1,
    total_count: 2,
    marked_seats: 1,
    total_seats: 2,
    rows: [row(), marked],
    club_admins: [],
    ...over,
  }) as Board;

function setup(data: Board = board()) {
  const startMark = jest.fn();
  const openDirect = jest.fn();
  const onScan = jest.fn();
  const split = splitAttendance(data.rows);
  renderWithProviders(
    <AttendanceBoardBody
      data={data}
      board={{ busyId: '', openDirect } as never}
      labels={labels}
      marked={split.marked}
      unmarked={split.unmarked}
      onMark={startMark}
      formatDateTime={(iso) => `at:${String(iso)}`}
      onPrimary="white"
      onScan={onScan}
    />,
  );
  return { startMark, openDirect, onScan };
}

describe('AttendanceBoardBody', () => {
  it('puts the count, the payout rule and the deadline in the summary card', () => {
    const { startMark, onScan } = setup();

    expect(screen.getByText(labels.summary(1, 2))).toBeOnTheScreen();
    expect(screen.getByTestId('attendance-summary-chip')).toHaveTextContent(
      `${labels.bookingsSummary(1, 2)} · ${labels.earningsTitle}`,
    );
    expect(screen.getByTestId('attendance-earnings-note')).toHaveTextContent(labels.earningsBody);
    expect(screen.getByText(labels.deadlineTitle('at:2026-08-31T14:00:00.000Z'))).toBeOnTheScreen();
    expect(screen.getByLabelText(labels.markedChip)).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('attendance-scan-cta'));
    fireEvent.press(screen.getByTestId('attendance-mark-m1'));
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(startMark).toHaveBeenCalledWith(expect.objectContaining({ membership_id: 'm1' }));
    expect(screen.queryByTestId('attendance-direct-cta')).not.toBeOnTheScreen();
    expect(screen.getByTestId('attendance-club-admin-card')).toBeOnTheScreen();
  });

  it('shows the lock instead of the payout rule once the board is closed', () => {
    const { startMark } = setup(board({ lock: 'COMPLETED', can_mark: false }));

    expect(screen.getByTestId('attendance-locked-note')).toBeOnTheScreen();
    expect(screen.queryByTestId('attendance-earnings-note')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('attendance-deadline-note')).not.toBeOnTheScreen();
    expect(screen.queryByTestId('attendance-scan-cta')).not.toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('attendance-mark-m1'));
    expect(startMark).not.toHaveBeenCalled();
  });

  it('gives a club admin the by-name door and says a finished roster is done', () => {
    const { openDirect } = setup(
      board({
        viewer: 'CLUB_ADMIN',
        rows: [marked],
        marked_count: 1,
        total_count: 1,
        marked_seats: 1,
        total_seats: 1,
      }),
    );

    fireEvent.press(screen.getByTestId('attendance-direct-cta'));
    expect(openDirect).toHaveBeenCalledTimes(1);
    expect(screen.getByText(labels.allMarked)).toBeOnTheScreen();
    expect(screen.queryByTestId('attendance-club-admin-card')).not.toBeOnTheScreen();
  });

  it('says so when nobody is on the roster', () => {
    setup(board({ rows: [], marked_count: 0, total_count: 0, marked_seats: 0, total_seats: 0 }));

    expect(screen.getByText(labels.emptyRoster)).toBeOnTheScreen();
    expect(screen.queryByTestId('attendance-unmarked')).not.toBeOnTheScreen();
  });
});
