import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { ApiError } from '@/utils/errors';
import { renderWithProviders } from '@/utils/test-utils';

import {
  AcceptVenueSmartStaffTaskDocument,
  CompleteVenueSmartStaffTaskDocument,
  VenueSmartStaffTasksDocument,
  VenueSmartTablesDocument,
} from '../queries';
import { VenueSmartFloorScreen } from '../../shared/VenueSmartEntryScreens';

type Handler = (vars: Record<string, unknown>) => unknown;
const mockRoutes = new Map<unknown, Handler>();
const mockRequest = jest.fn((doc: unknown, vars: Record<string, unknown>) => {
  const handler = mockRoutes.get(doc);
  return handler ? Promise.resolve().then(() => handler(vars)) : new Promise(() => undefined);
});
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: (doc: unknown, vars: Record<string, unknown>) => mockRequest(doc, vars),
}));

let mockFlags: { key: string; enabled: boolean }[] | undefined;
jest.mock('@/hooks/useFeatureFlag', () => ({ usePublicFeatureFlags: () => mockFlags }));
jest.mock('@/hooks/useMyVenues', () => ({
  useMyVenues: () => ({ venueId: 'v1', isLoading: false }),
}));
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
  useIsFocused: () => true,
}));

const on = (...keys: string[]) => keys.map((key) => ({ key, enabled: true }));
const T1 = {
  id: 't1',
  label: 'T1',
  area: '',
  floor: '',
  seats: 4,
  status: 'AVAILABLE',
  status_source: 'STAFF',
};
const CALL = {
  id: 'k1',
  table_label: 'T1',
  kind: 'SERVICE_CALL',
  status: 'OPEN',
  accepted_by: '',
  created_at: '2026-12-17T09:00:00.000Z',
};
const CLEAN = {
  id: 'k2',
  table_label: 'T4',
  kind: 'CLEAN_TABLE',
  status: 'ACCEPTED',
  accepted_by: 'Owner',
  created_at: '2026-12-17T10:00:00.000Z',
};
const taskList = (tasks: object[]) => ({ venueStaffTasks: { tasks } });
const taskCalls = () =>
  mockRequest.mock.calls.filter(([doc]) => doc === VenueSmartStaffTasksDocument);

beforeEach(() => {
  jest.clearAllMocks();
  mockRoutes.clear();
  mockFlags = on(VENUE_SMART_FLAGS.TABLES, VENUE_SMART_FLAGS.STAFF_TASKS);
  mockRoutes.set(VenueSmartTablesDocument, () => ({ venueTables: { tables: [T1], floors: [] } }));
});

const render = async () => {
  renderWithProviders(<VenueSmartFloorScreen />);
  await screen.findByText('Free');
};

describe('Guests calling', () => {
  it('asks for nothing while staff tasks are off', async () => {
    mockFlags = on(VENUE_SMART_FLAGS.TABLES);
    await render();
    expect(taskCalls()).toHaveLength(0);
    expect(screen.queryByText('Guests calling')).toBeNull();
  });

  it('stays hidden while no guest is calling', async () => {
    mockRoutes.set(VenueSmartStaffTasksDocument, () => taskList([]));
    await render();
    await waitFor(() => expect(taskCalls()).toHaveLength(1));
    expect(screen.queryByText('Guests calling')).toBeNull();
  });

  it('stays hidden when the server says staff tasks are off', async () => {
    mockRoutes.set(VenueSmartStaffTasksDocument, () => {
      throw new ApiError('off', 200, { code: 'FEATURE_DISABLED' });
    });
    await render();
    await waitFor(() => expect(taskCalls()).toHaveLength(1));
    expect(screen.queryByText('Guests calling')).toBeNull();
    expect(screen.queryByTestId('staff-tasks-failed')).toBeNull();
  });

  it('lists the newest first; a taken task shows who took it and only Done', async () => {
    mockRoutes.set(VenueSmartStaffTasksDocument, () => taskList([CALL, CLEAN]));
    await render();
    expect(await screen.findByText('Guests calling')).toBeTruthy();
    const rows = screen.getAllByTestId(/^staff-task-k\d$/);
    expect(rows.map((row) => row.props.testID)).toEqual(['staff-task-k2', 'staff-task-k1']);
    expect(
      within(screen.getByTestId('staff-task-k2')).getByText(/Needs clearing · Taken by Owner/),
    ).toBeTruthy();
    expect(within(screen.getByTestId('staff-task-k1')).getByText(/Calling for staff/)).toBeTruthy();
    expect(screen.queryByTestId('staff-task-accept-k2')).toBeNull();
    expect(screen.getByLabelText('Accept T1')).toBeTruthy();
    expect(screen.getByLabelText('Done T4')).toBeTruthy();
  });

  it('accepts a call and finishes a task, reading the list again after each', async () => {
    const accept = jest.fn(() => ({ acceptVenueStaffTask: { id: 'k1' } }));
    const complete = jest.fn(() => ({ completeVenueStaffTask: { id: 'k2' } }));
    mockRoutes.set(VenueSmartStaffTasksDocument, () => taskList([CALL, CLEAN]));
    mockRoutes.set(AcceptVenueSmartStaffTaskDocument, accept);
    mockRoutes.set(CompleteVenueSmartStaffTaskDocument, complete);
    await render();
    fireEvent.press(await screen.findByTestId('staff-task-accept-k1'));
    await waitFor(() => expect(taskCalls()).toHaveLength(2));
    expect(accept).toHaveBeenCalledWith({ id: 'k1' });
    fireEvent.press(screen.getByTestId('staff-task-done-k2'));
    await waitFor(() => expect(taskCalls()).toHaveLength(3));
    expect(complete).toHaveBeenCalledWith({ id: 'k2' });
  });

  it('says a refused Accept plainly and keeps the list', async () => {
    mockRoutes.set(VenueSmartStaffTasksDocument, () => taskList([CALL]));
    mockRoutes.set(AcceptVenueSmartStaffTaskDocument, () => {
      throw new Error('');
    });
    await render();
    fireEvent.press(await screen.findByTestId('staff-task-accept-k1'));
    expect(await screen.findByText('That did not go through. Try again.')).toBeTruthy();
    expect(taskCalls()).toHaveLength(1);
    expect(screen.getByTestId('staff-task-k1')).toBeTruthy();
  });

  it('says a failed load plainly and loads again on Try again', async () => {
    let calls = 0;
    mockRoutes.set(VenueSmartStaffTasksDocument, () => {
      calls += 1;
      if (calls === 1) throw new Error('network');
      return taskList([CALL]);
    });
    await render();
    expect(await screen.findByText('Guest calls did not load.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('staff-tasks-failed-retry'));
    expect(await screen.findByText('Guests calling')).toBeTruthy();
  });
});
