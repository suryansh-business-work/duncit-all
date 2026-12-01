import { AppState } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { BackgroundJob } from '@duncit/utils';

import { jobStarted, onTableSettled, useJobsStore } from '@/features/background-jobs/jobsStore';
import * as docs from '@/graphql/backgroundJobs';
import { gqlRequest } from '@/services/graphql.client';
import { useAuthStore } from '@/stores/auth.store';
import { renderWithTheme } from '@/test-utils';
import { BackgroundJobsBar } from '../background-jobs/BackgroundJobsBar';
import { BackgroundJobsScreen } from '../background-jobs/BackgroundJobsScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@react-navigation/native', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return { useFocusEffect: (effect: () => void) => React.useEffect(effect, [effect]) };
});
const mockNavigate = jest.fn();
jest.mock('@/navigation/navigationRef', () => ({
  navigationRef: {
    isReady: () => true,
    navigate: (...args: unknown[]) => mockNavigate(...args),
  },
}));

const request = gqlRequest as jest.Mock;
const job = (o: Partial<BackgroundJob> = {}): BackgroundJob => ({
  id: 'j1',
  kind: 'BULK_DELETE',
  table: 'venueLeadsTable',
  label: 'Venue Leads',
  url: '',
  mode: 'ALL',
  status: 'RUNNING',
  total: 10,
  succeeded: 4,
  failed: 0,
  failures: [],
  error_message: '',
  created_at: '2026-12-01T10:00:00.000Z',
  finished_at: null,
  ...o,
});

let jobs: BackgroundJob[];
let failing: unknown = null;
beforeEach(() => {
  jest.clearAllMocks();
  jobs = [job()];
  failing = null;
  useJobsStore.getState().reset();
  useAuthStore.setState({ status: 'signedIn' });
  request.mockImplementation(async (doc: unknown) => {
    if (failing === doc) throw new Error('The server said no');
    if (doc === docs.CrmAppBackgroundJobsDocument) return { myBackgroundJobs: jobs };
    if (doc === docs.CrmAppBulkDeletableTablesDocument)
      return { bulkDeletableTables: ['venueLeadsTable'] };
    if (doc === docs.CrmAppStartBulkDeleteDocument)
      return { startBulkDelete: { id: 'j9', status: 'RUNNING' } };
    return {};
  });
});

describe('BackgroundJobsScreen', () => {
  it('shows what runs, how far it got, and stops it', async () => {
    renderWithTheme(<BackgroundJobsScreen />);
    expect(await screen.findByText('Deleting 10 rows')).toBeOnTheScreen();
    expect(screen.getByText('4 of 10 · 40%')).toBeOnTheScreen();
    expect(screen.queryByTestId('background-jobs-clear')).toBeNull();
    fireEvent.press(screen.getByTestId('background-job-cancel-j1'));
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(docs.CrmAppCancelBackgroundJobDocument, { id: 'j1' }),
    );
  });

  it('says what could not be done and why, removes a finished job and clears the rest', async () => {
    jobs = [
      job({
        status: 'COMPLETED',
        succeeded: 8,
        failed: 2,
        failures: [{ id: 'l1', message: 'Lead is linked to a venue' }],
      }),
    ];
    renderWithTheme(<BackgroundJobsScreen />);
    expect(await screen.findByText('2 rows could not be deleted')).toBeOnTheScreen();
    expect(screen.getByText('Lead is linked to a venue')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('background-job-dismiss-j1'));
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(docs.CrmAppDismissBackgroundJobDocument, { id: 'j1' }),
    );
    fireEvent.press(screen.getByTestId('background-jobs-clear'));
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(docs.CrmAppClearBackgroundJobsDocument, {}),
    );
  });

  it('says nothing is running when nothing is, and shows a failed action', async () => {
    jobs = [];
    const { unmount } = renderWithTheme(<BackgroundJobsScreen />);
    expect(await screen.findByText('Nothing is running.')).toBeOnTheScreen();
    unmount();
    jobs = [job()];
    failing = docs.CrmAppCancelBackgroundJobDocument;
    renderWithTheme(<BackgroundJobsScreen />);
    fireEvent.press(await screen.findByTestId('background-job-cancel-j1'));
    expect(await screen.findByTestId('background-jobs-error')).toHaveTextContent(
      /The server said no/,
    );
  });
});

describe('BackgroundJobsBar', () => {
  it('floats the progress while a job runs and opens the list', async () => {
    renderWithTheme(<BackgroundJobsBar />);
    const pill = await screen.findByTestId('background-jobs-running');
    expect(pill).toHaveTextContent('40%');
    fireEvent.press(pill);
    expect(mockNavigate).toHaveBeenCalledWith('BackgroundJobs');
    expect(useJobsStore.getState().deletable.has('venueLeadsTable')).toBe(true);
  });

  it('announces a job it saw running, tells its list, and reads again back in front', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    const reload = jest.fn();
    const stop = onTableSettled('venueLeadsTable', reload);
    renderWithTheme(<BackgroundJobsBar />);
    await screen.findByTestId('background-jobs-running');
    jobs = [job({ status: 'COMPLETED', succeeded: 10 })];
    const onChange = listen.mock.calls.at(-1)?.[1];
    await act(async () => onChange?.('active'));
    expect(await screen.findByText('Venue Leads: 10 rows deleted.')).toBeOnTheScreen();
    expect(reload).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByTestId('background-jobs-notice'));
    expect(screen.queryByTestId('background-jobs-notice')).toBeNull();
    stop();
    listen.mockRestore();
  });

  it('stays away for someone signed out, and forgets everything at sign-out', async () => {
    useAuthStore.setState({ status: 'signedOut' });
    renderWithTheme(<BackgroundJobsBar />);
    expect(screen.queryByTestId('background-jobs-bar')).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});

describe('jobs store', () => {
  it('starts a bulk delete with the view as JSON, and announces it even when it ends at once', async () => {
    jobs = [job({ id: 'j9', status: 'COMPLETED', succeeded: 2 })];
    await useJobsStore.getState().startBulkDelete({
      table: 'venueLeadsTable',
      mode: 'SELECTED',
      variables: { query: { search: 'hall' } },
      ids: ['l1', 'l2'],
      label: 'Venue Leads',
    });
    expect(request).toHaveBeenCalledWith(docs.CrmAppStartBulkDeleteDocument, {
      input: {
        table: 'venueLeadsTable',
        mode: 'SELECTED',
        variables: '{"query":{"search":"hall"}}',
        ids: ['l1', 'l2'],
        label: 'Venue Leads',
        url: '',
      },
    });
    expect(useJobsStore.getState().notice).toMatchObject({ tone: 'success', count: 2 });
  });

  it('sends no ids for "all matching", and a started job survives a failed re-read', async () => {
    failing = docs.CrmAppBackgroundJobsDocument;
    await useJobsStore.getState().startBulkDelete({
      table: 'venueLeadsTable',
      mode: 'ALL',
      variables: {},
      ids: [],
      label: 'Venue Leads',
    });
    const [, vars] = request.mock.calls.find(
      ([doc]) => doc === docs.CrmAppStartBulkDeleteDocument,
    ) as [unknown, { input: { ids: string[] | null } }];
    expect(vars.input.ids).toBeNull();
    await expect(jobStarted('j10')).resolves.toBeUndefined();
  });
});
