import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import { useJobsStore } from '@/features/background-jobs/jobsStore';
import { useCardFactsStore } from '@/features/leads-list/cardFacts';
import * as jobDocs from '@/graphql/backgroundJobs';
import * as docs from '@/graphql/leadLists';
import { CrmAppContactEmailStatusesDocument } from '@/graphql/leadTabs';
import { gqlRequest } from '@/services/graphql.client';
import { pressHeaderRight, renderWithTheme } from '@/test-utils';
import { LeadListScreen } from '../leads/LeadListScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
const mockNav = { navigate: jest.fn(), setOptions: jest.fn() };
let mockKind = 'VENUE_LEAD';
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: { kind: mockKind } }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
}));

/** Leads › one kind › the ⋯ tools: Excel files, download, selecting and bulk delete. */

const request = gqlRequest as jest.Mock;
const share = Sharing.shareAsync as jest.Mock;
const WAIT = { timeout: 3000 };
const lead = (id: string, name: string, over: Record<string, unknown> = {}) => ({
  id,
  name,
  city: 'Pune',
  lead_status: 'New',
  priority: 'High',
  assigned_to: null,
  next_follow_up_date: '2026-12-05T06:00:00.000Z',
  created_at: '2026-11-02T06:00:00.000Z',
  super_category: null,
  contacts: [{ mobile_number: '9811000001', email: null }],
  is_duplicate: false,
  distance_km: null,
  geo_precision: null,
  quality: null,
  matched_user: null,
  ...over,
});
const ROWS = [
  lead('v1', 'Grand, Hall', {
    super_category: { name: 'Sports' },
    contacts: [{ mobile_number: '9811000001', email: 'a@b.co' }],
    quality: {
      score: 72.4,
      classification_label: 'Warm',
      tone: 'warning',
      qualification: 'QUALIFIED',
      verification: 'COMPLETE',
    },
    matched_user: { platforms_used: ['WEB', 'ANDROID'], last_activity_at: null },
  }),
  lead('v2', 'Nomad', { city: null, matched_user: null }),
];
let file: (vars: Record<string, unknown>) => unknown;
const serve = () =>
  request.mockImplementation(async (doc: unknown, vars: Record<string, unknown> = {}) => {
    if (doc === docs.CrmAppVenueLeadsTableDocument)
      return { venueLeadsTable: { total: ROWS.length, unplaced: null, rows: ROWS } };
    if (doc === docs.CrmAppHostLeadsTableDocument)
      return { hostLeadsTable: { total: ROWS.length, unplaced: null, rows: ROWS } };
    if (doc === docs.CrmAppCreatorLeadsTableDocument)
      return { creatorLeadsTable: { total: ROWS.length, unplaced: null, rows: ROWS } };
    if (doc === CrmAppContactEmailStatusesDocument) return { crmEmailStatuses: [] };
    if (doc === docs.CrmAppExcelTemplateDocument) return { crmExcelTemplate: await file(vars) };
    if (doc === docs.CrmAppExcelExportDocument) return { crmExcelExport: await file(vars) };
    if (doc === docs.CrmAppRecalculateLeadScoresDocument)
      return { recalculateCrmLeadQualityScores: { job_id: 'j9', total: 2 } };
    if (doc === jobDocs.CrmAppBackgroundJobsDocument) return { myBackgroundJobs: [] };
    if (doc === jobDocs.CrmAppStartBulkDeleteDocument)
      return { startBulkDelete: { id: 'j1', status: 'RUNNING' } };
    throw new Error('unexpected operation');
  });
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const open = async () => {
  renderWithTheme(<LeadListScreen />);
  await screen.findByTestId('lead-list-row-v1', {}, WAIT);
};
const tool = async (key: string) => {
  pressHeaderRight(mockNav.setOptions);
  await act(async () => fireEvent.press(screen.getByTestId(`lead-list-tools-${key}`)));
};
const written = () => (FileSystem.writeAsStringAsync as jest.Mock).mock.calls.at(-1) as string[];

beforeEach(() => {
  jest.clearAllMocks();
  mockKind = 'VENUE_LEAD';
  useCardFactsStore.setState({ choices: {}, hydrated: true });
  useJobsStore.setState({ deletable: new Set(['venueLeadsTable']), jobs: [], notice: null });
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  file = () => ({ filename: 'venue-leads.xlsx', content_base64: 'UEsDBA==' });
  serve();
});

describe('Excel files', () => {
  it('offers the portal’s tools in its order, then the phone’s own', async () => {
    await open();
    pressHeaderRight(mockNav.setOptions);
    const labels = within(screen.getByTestId('lead-list-tools'))
      .getAllByTestId(/^lead-list-tools-/)
      .map((item) => item.props['aria-label'] as string);
    expect(labels.slice(0, 9)).toEqual([
      'Manage Services',
      'Fill with AI',
      'Template',
      'Import',
      'Export',
      'Nearby leads',
      'Recalculate scores',
      'Select leads',
      'Show on cards',
    ]);
    expect(labels).toContain('Change logs');
    expect(labels).toContain('Delete all matching rows');
  });

  it('shares the blank template and the export of this kind', async () => {
    await open();
    await tool('template');
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(callsTo(docs.CrmAppExcelTemplateDocument)[0]?.[1]).toEqual({ entity: 'VENUE_LEAD' });
    expect(written()).toEqual([
      'file:///cache/venue-leads.xlsx',
      'UEsDBA==',
      { encoding: 'base64' },
    ]);
    await tool('export');
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    expect(callsTo(docs.CrmAppExcelExportDocument)[0]?.[1]).toEqual({ entity: 'VENUE_LEAD' });
    expect(screen.queryByTestId('lead-list-error')).toBeNull();
  });

  it('asks the server once while a file is being prepared', async () => {
    let finish: (value: unknown) => void = () => undefined;
    file = () => new Promise((resolve) => (finish = resolve));
    await open();
    await tool('export');
    expect(screen.getByTestId('lead-list-busy')).toHaveTextContent('Working…');
    await tool('export');
    expect(callsTo(docs.CrmAppExcelExportDocument)).toHaveLength(1);
    await act(async () => finish({ filename: 'x.xlsx', content_base64: 'UEsDBA==' }));
    expect(screen.queryByTestId('lead-list-busy')).toBeNull();
    expect(share).toHaveBeenCalledTimes(1);
  });

  it('says why a file could not be made, and when the phone cannot share one', async () => {
    file = () => {
      throw new Error('Only CRM managers can export');
    };
    await open();
    await tool('export');
    expect(
      within(screen.getByTestId('lead-list-error')).getByText('Only CRM managers can export'),
    ).toBeOnTheScreen();
    file = () => ({ filename: 'x.xlsx', content_base64: 'UEsDBA==' });
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(false);
    await tool('export');
    expect(
      within(screen.getByTestId('lead-list-error')).getByText('This phone cannot share files.'),
    ).toBeOnTheScreen();
    expect(share).not.toHaveBeenCalled();
  });

  it('downloads the template from inside the import sheet', async () => {
    mockKind = 'HOST_LEAD';
    await open();
    await tool('import');
    await act(async () => fireEvent.press(screen.getByTestId('import-template')));
    expect(callsTo(docs.CrmAppExcelTemplateDocument)[0]?.[1]).toEqual({ entity: 'HOST_LEAD' });
    await waitFor(() => expect(share).toHaveBeenCalled());
    file = () => {
      throw new Error('No template');
    };
    await act(async () => fireEvent.press(screen.getByTestId('import-template')));
    expect(within(screen.getByTestId('import-error')).getByText('No template')).toBeOnTheScreen();
  });

  it('has no Excel files or AI for creator leads', async () => {
    mockKind = 'CREATOR_LEAD';
    await open();
    pressHeaderRight(mockNav.setOptions);
    for (const key of ['ai', 'template', 'import', 'export', 'services'])
      expect(screen.queryByTestId(`lead-list-tools-${key}`)).toBeNull();
  });
});

describe('Download', () => {
  it('writes every portal column, shown on the card or not, under the portal’s headings', async () => {
    await open();
    await tool('download-loaded-csv');
    await waitFor(() => expect(share).toHaveBeenCalled());
    const [uri, text] = written();
    expect(uri).toBe('file:///cache/crm-venue-leads-loaded.csv');
    const [header, first, second] = (text ?? '').slice(1).split('\r\n');
    expect(header).toBe(
      'Venue,Quality Score,Qualification,Verification,Devices,Last activity,Email,City,Status,Priority,Super Category,Assigned To,Follow-up,Created',
    );
    expect(first).toBe(
      '"Grand, Hall",72.4,Qualified,Verification complete,"Android, Web",Not recorded yet,a@b.co,Pune,New,High,Sports,—,05 Dec 2026,02 Nov 2026',
    );
    expect(second).toBe('Nomad,,,,Not on Duncit,—,,—,New,High,—,—,05 Dec 2026,02 Nov 2026');
  });

  it('reads every match with the view’s own query, without disturbing the list', async () => {
    await open();
    const reads = callsTo(docs.CrmAppVenueLeadsTableDocument).length;
    await tool('download-all-json');
    await waitFor(() => expect(share).toHaveBeenCalled());
    const calls = callsTo(docs.CrmAppVenueLeadsTableDocument);
    expect(calls).toHaveLength(reads + 1);
    expect(calls.at(-1)?.[1]).toMatchObject({
      near: null,
      query: { page: 1, page_size: 100, sort_by: 'next_follow_up_date', filters: [] },
    });
    expect(JSON.parse(written()[1] ?? '[]')).toHaveLength(2);
  });
});

describe('Selecting leads', () => {
  it('ticks cards from the tools, deletes the ticked ones on the server, then stops', async () => {
    await open();
    await tool('select');
    expect(screen.getByTestId('lead-select-hint')).toBeOnTheScreen();
    expect(screen.queryByTestId('lead-list-new')).toBeNull();
    expect(screen.queryByTestId('lead-list-call-v1')).toBeNull();
    const card = screen.getByTestId('lead-list-row-v1');
    expect(card).toHaveProp('role', 'checkbox');
    expect(card).toHaveProp('aria-checked', false);

    fireEvent.press(card);
    expect(screen.getByTestId('lead-list-row-v1')).toHaveProp('aria-checked', true);
    expect(mockNav.navigate).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('lead-ticks-all'));
    expect(screen.getByTestId('lead-list-row-v2')).toHaveProp('aria-checked', true);

    await act(async () => fireEvent.press(screen.getByTestId('lead-ticks-delete')));
    await act(async () => fireEvent.press(screen.getByTestId('bulk-delete-dialog-confirm')));
    const { input } = callsTo(jobDocs.CrmAppStartBulkDeleteDocument)[0]?.[1];
    expect(input).toMatchObject({
      table: 'venueLeadsTable',
      mode: 'SELECTED',
      ids: ['v1', 'v2'],
      label: 'Venue Leads',
    });
    expect(JSON.parse(input.variables)).toEqual({
      query: {
        search: null,
        page: 1,
        page_size: 25,
        sort_by: 'next_follow_up_date',
        sort_dir: 'asc',
        filters: [],
      },
    });
    expect(screen.queryByTestId('lead-ticks')).toBeNull();
    expect(screen.getByTestId('lead-list-new')).toBeOnTheScreen();
  });

  it('starts from one card’s actions, and ends when its tick is cleared', async () => {
    await open();
    fireEvent(screen.getByTestId('lead-list-row-v2'), 'onLongPress');
    fireEvent.press(screen.getByTestId('lead-list-actions-select'));
    expect(screen.getByTestId('lead-list-row-v2')).toHaveProp('aria-checked', true);
    expect(screen.getByText('1 selected')).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('lead-ticks-clear'));
    expect(screen.getByTestId('lead-list-row-v2')).toHaveProp('role', 'button');
    expect(screen.getByTestId('lead-list-new')).toBeOnTheScreen();
  });

  it('can be cancelled before anything is ticked', async () => {
    await open();
    await tool('select');
    fireEvent.press(screen.getByTestId('lead-select-cancel'));
    expect(screen.queryByTestId('lead-select-hint')).toBeNull();
    fireEvent.press(screen.getByTestId('lead-list-row-v1'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', { kind: 'VENUE_LEAD', id: 'v1' });
  });

  it('drops the ticks when the search changes, so nobody deletes leads they no longer see', async () => {
    await open();
    await tool('select');
    fireEvent.press(screen.getByTestId('lead-list-row-v1'));
    fireEvent.changeText(screen.getByTestId('lead-list-search'), 'nomad');
    expect(screen.getByTestId('lead-list-row-v1')).toHaveProp('aria-checked', false);
    expect(screen.getByTestId('lead-select-hint')).toBeOnTheScreen();
  });

  it('offers no bulk delete where the server does not', async () => {
    useJobsStore.setState({ deletable: new Set() });
    await open();
    await tool('select');
    fireEvent.press(screen.getByTestId('lead-list-row-v1'));
    expect(screen.queryByTestId('lead-ticks-delete')).toBeNull();
    pressHeaderRight(mockNav.setOptions);
    expect(screen.queryByTestId('lead-list-tools-delete-all')).toBeNull();
  });
});

describe('Background work on the list', () => {
  const job = (status: string) => ({
    id: 'j1',
    kind: 'BULK_DELETE',
    status,
    table: 'venueLeadsTable',
    label: 'Venue Leads',
    total: 2,
    succeeded: 2,
    failed: 0,
    failures: [],
    mode: 'SELECTED',
    error_message: '',
  });

  it('reads the list again when a bulk delete of it ends', async () => {
    await open();
    const jobs = (status: string) => {
      const base = request.getMockImplementation();
      request.mockImplementation(async (doc: unknown, vars: Record<string, unknown>) =>
        doc === jobDocs.CrmAppBackgroundJobsDocument
          ? { myBackgroundJobs: [job(status)] }
          : base?.(doc, vars),
      );
    };
    jobs('RUNNING');
    await act(async () => useJobsStore.getState().load());
    const reads = callsTo(docs.CrmAppVenueLeadsTableDocument).length;
    jobs('COMPLETED');
    await act(async () => useJobsStore.getState().load());
    await waitFor(() =>
      expect(callsTo(docs.CrmAppVenueLeadsTableDocument).length).toBeGreaterThan(reads),
    );
  });

  it('shows a re-score among the background tasks at once', async () => {
    await open();
    await tool('recalculate');
    await act(async () => fireEvent.press(screen.getByTestId('recalculate-dialog-confirm')));
    await waitFor(() => expect(callsTo(jobDocs.CrmAppBackgroundJobsDocument)).toHaveLength(1));
  });
});
