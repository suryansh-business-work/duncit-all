import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

import {
  CrmAppDashboardDocument,
  CrmAppDashboardLayoutDocument,
  CrmAppResetDashboardLayoutDocument,
  CrmAppSaveDashboardLayoutDocument,
} from '@/graphql/dashboard';
import { CrmAppLeadOptionsDocument } from '@/graphql/leadEditor';
import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { DashboardScreen } from '../dashboard/DashboardScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const request = gqlRequest as jest.Mock;
const today = new Date().toISOString();
const lastYear = new Date(new Date().getFullYear() - 1, 5, 1).toISOString();

const OPTIONS = {
  crmLeadConfig: {
    venue_types: [],
    venue_lead_statuses: ['New', 'Won'],
    host_lead_statuses: ['New', 'Contacted'],
    priorities: ['High', 'Low'],
  },
  categories: [
    { id: 'c1', name: 'Sports', is_active: true },
    { id: 'c2', name: 'Retired', is_active: false },
  ],
};
const LEADS = {
  venueLeads: [
    {
      id: 'v1',
      lead_status: 'Won',
      priority: 'High',
      created_at: today,
      super_category_id: 'c1',
      super_category: { name: 'Sports' },
      services_offered: [{ service: 'DJ', custom_name: null }],
    },
    {
      id: 'v2',
      lead_status: 'New',
      priority: 'Low',
      created_at: lastYear,
      super_category_id: null,
      super_category: null,
      services_offered: [],
    },
  ],
  hostLeads: [
    {
      id: 'h1',
      lead_status: 'Contacted',
      priority: 'High',
      created_at: today,
      super_category_id: 'c1',
      super_category: { name: 'Sports' },
      services_offered: [{ service: 'DJ', custom_name: null }],
    },
  ],
};

type Slot = { widget_id: string; x: number; y: number; w: number; h: number };
let savedLayout: { items: Slot[] } | null = null;
let layoutFails: 'read' | 'save' | 'reset' | null = null;
const serve = (leads: unknown = LEADS) =>
  request.mockImplementation(async (doc: unknown, vars: { items?: Slot[] } = {}) => {
    if (doc === CrmAppLeadOptionsDocument) return OPTIONS;
    if (doc === CrmAppDashboardLayoutDocument) {
      if (layoutFails === 'read') throw new Error('offline');
      return { myDashboardLayout: savedLayout };
    }
    if (doc === CrmAppSaveDashboardLayoutDocument) {
      if (layoutFails === 'save') throw new Error('');
      return { saveDashboardLayout: { items: vars.items } };
    }
    if (doc === CrmAppResetDashboardLayoutDocument) {
      if (layoutFails === 'reset') throw new Error('');
      return { resetDashboardLayout: true };
    }
    if (doc === CrmAppDashboardDocument) {
      if (leads instanceof Error) throw leads;
      return leads;
    }
    throw new Error('unexpected operation');
  });

const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const press = (testID: string) => act(async () => fireEvent.press(screen.getByTestId(testID)));
/** The sections in the order they stand on screen, while the layout is arranged. */
const sections = () =>
  screen
    .getAllByTestId(/^dashboard-section-/)
    .map((node) => String(node.props.testID).replace('dashboard-section-', ''));

beforeEach(() => {
  jest.clearAllMocks();
  savedLayout = null;
  layoutFails = null;
  (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(true);
  serve();
});

describe('DashboardScreen', () => {
  it('shows this month’s KPIs, counted as the portal counts them', async () => {
    renderWithTheme(<DashboardScreen />);
    expect(await screen.findByTestId('kpi-venue')).toHaveProp('aria-label', 'Venue Leads: 1');
    expect(screen.getByTestId('kpi-host')).toHaveProp('aria-label', 'Host Leads: 1');
    expect(screen.getByTestId('kpi-total')).toHaveProp('aria-label', 'Total Leads: 2');
    expect(screen.getByTestId('kpi-won')).toHaveProp('aria-label', 'Won %: 50%');
    expect(screen.getByTestId('kpi-services')).toHaveProp('aria-label', 'Services Offered: 1');
    expect(screen.getByLabelText('Contacted: 0 venue, 1 host')).toBeOnTheScreen();
    expect(screen.getByLabelText('Sports: 1 venue, 1 host')).toBeOnTheScreen();
    expect(screen.getByLabelText('DJ: 2')).toBeOnTheScreen();
  });

  it('counts last year’s lead only under All time, and files it as Uncategorised', async () => {
    renderWithTheme(<DashboardScreen />);
    await screen.findByTestId('kpi-total');
    fireEvent.press(screen.getByTestId('dashboard-range-all'));
    await waitFor(() =>
      expect(screen.getByTestId('kpi-total')).toHaveProp('aria-label', 'Total Leads: 3'),
    );
    expect(screen.getByLabelText('Uncategorised: 1 venue, 0 host')).toBeOnTheScreen();
  });

  it('narrows to a custom From–To range, and keeps the range when a pick is cancelled', async () => {
    const open = DateTimePickerAndroid.open as jest.Mock;
    const lastYearDay = new Date(lastYear);
    renderWithTheme(<DashboardScreen />);
    await screen.findByTestId('kpi-total');
    fireEvent.press(screen.getByTestId('dashboard-range-custom'));
    // Both ends open: every lead counts.
    await waitFor(() =>
      expect(screen.getByTestId('kpi-total')).toHaveProp('aria-label', 'Total Leads: 3'),
    );
    open.mockImplementationOnce(({ onChange }) => onChange({ type: 'set' }, lastYearDay));
    fireEvent.press(screen.getByTestId('dashboard-to'));
    // Up to last year's day: only last year's lead.
    await waitFor(() =>
      expect(screen.getByTestId('kpi-total')).toHaveProp('aria-label', 'Total Leads: 1'),
    );
    expect(open.mock.calls.at(-1)?.[0]).toMatchObject({ mode: 'date' });
    open.mockImplementationOnce(({ onChange }) => onChange({ type: 'dismissed' }));
    fireEvent.press(screen.getByTestId('dashboard-from'));
    expect(screen.getByTestId('kpi-total')).toHaveProp('aria-label', 'Total Leads: 1');
  });

  it('says when a range holds no leads', async () => {
    serve({ venueLeads: [], hostLeads: [] });
    renderWithTheme(<DashboardScreen />);
    expect(await screen.findByTestId('kpi-total')).toHaveProp('aria-label', 'Total Leads: 0');
    expect(screen.getAllByText('No leads in this range.').length).toBeGreaterThan(0);
  });

  it('shows why it could not load, and retries', async () => {
    serve(new Error('offline'));
    renderWithTheme(<DashboardScreen />);
    expect(await screen.findByText('offline')).toBeOnTheScreen();
    serve();
    fireEvent.press(screen.getByTestId('state-retry'));
    expect(await screen.findByTestId('kpi-total')).toBeOnTheScreen();
  });
});

describe('arranging the dashboard', () => {
  const DEFAULT_ORDER = [
    'kpis',
    'stage-chart',
    'priority-chart',
    'super-category-chart',
    'services-chart',
  ];

  it('moves a section and saves the whole arrangement under the portal’s dashboard', async () => {
    renderWithTheme(<DashboardScreen />);
    await screen.findByTestId('kpi-total');
    expect(screen.queryByTestId('dashboard-section-kpis')).toBeNull();
    await press('dashboard-customise');
    expect(sections()).toEqual(DEFAULT_ORDER);
    expect(screen.getByTestId('dashboard-save')).toBeDisabled();
    expect(screen.getByTestId('dashboard-earlier-kpis')).toBeDisabled();
    expect(screen.getByTestId('dashboard-later-services-chart')).toBeDisabled();
    await press('dashboard-earlier-services-chart');
    await press('dashboard-earlier-services-chart');
    expect(sections()).toEqual([
      'kpis',
      'stage-chart',
      'services-chart',
      'priority-chart',
      'super-category-chart',
    ]);
    await press('dashboard-save');
    const [, vars] = callsTo(CrmAppSaveDashboardLayoutDocument)[0] ?? [];
    expect(vars.dashboard_id).toBe('crm.overview');
    expect(vars.items).toHaveLength(5);
    expect(vars.items).toContainEqual({ widget_id: 'kpis', x: 0, y: 0, w: 12, h: 2 });
    // Saved: out of edit mode, and the new order stays.
    expect(screen.queryByTestId('dashboard-save')).toBeNull();
    await press('dashboard-customise');
    expect(sections().indexOf('services-chart')).toBe(2);
  });

  it('shows the order saved on the portal, and puts it back when arranging is cancelled', async () => {
    savedLayout = {
      items: [
        { widget_id: 'services-chart', x: 0, y: 0, w: 12, h: 6 },
        { widget_id: 'kpis', x: 0, y: 6, w: 12, h: 2 },
        { widget_id: 'no-longer-here', x: 0, y: 8, w: 1, h: 1 },
      ],
    };
    renderWithTheme(<DashboardScreen />);
    await screen.findByTestId('kpi-total');
    await press('dashboard-customise');
    const arranged = sections();
    // The two saved ones first; the ones shipped since follow in their own order.
    expect(arranged.slice(0, 2)).toEqual(['services-chart', 'kpis']);
    expect(arranged).toHaveLength(5);
    await press('dashboard-later-services-chart');
    expect(sections()[0]).toBe('kpis');
    await press('dashboard-cancel');
    await press('dashboard-customise');
    expect(sections()).toEqual(arranged);
    expect(callsTo(CrmAppSaveDashboardLayoutDocument)).toHaveLength(0);
  });

  it('resets to the default only after a confirm', async () => {
    savedLayout = { items: [{ widget_id: 'services-chart', x: 0, y: 0, w: 12, h: 6 }] };
    renderWithTheme(<DashboardScreen />);
    await screen.findByTestId('kpi-total');
    await press('dashboard-customise');
    expect(sections()[0]).toBe('services-chart');
    await press('dashboard-reset');
    await press('dashboard-reset-dialog-cancel');
    expect(callsTo(CrmAppResetDashboardLayoutDocument)).toHaveLength(0);
    await press('dashboard-reset');
    await press('dashboard-reset-dialog-confirm');
    expect(callsTo(CrmAppResetDashboardLayoutDocument)[0]?.[1]).toEqual({
      dashboard_id: 'crm.overview',
    });
    await press('dashboard-customise');
    expect(sections()).toEqual(DEFAULT_ORDER);
  });

  it('says when the arrangement could not be read, saved or reset, and keeps what was moved', async () => {
    layoutFails = 'read';
    renderWithTheme(<DashboardScreen />);
    await screen.findByTestId('kpi-total');
    expect(screen.getByTestId('dashboard-layout-error')).toHaveTextContent(
      /Could not load your saved layout/,
    );
    layoutFails = 'save';
    await press('dashboard-customise');
    await press('dashboard-later-kpis');
    await press('dashboard-save');
    expect(screen.getByTestId('dashboard-layout-error')).toHaveTextContent(
      /Could not save your layout/,
    );
    expect(sections()[0]).toBe('stage-chart');
    layoutFails = 'reset';
    await press('dashboard-reset');
    await press('dashboard-reset-dialog-confirm');
    expect(screen.getByTestId('dashboard-layout-error')).toHaveTextContent(
      /Could not reset your layout/,
    );
    expect(screen.queryByTestId('dashboard-reset-dialog')).toBeNull();
  });
});

describe('sharing the dashboard', () => {
  it('shares the numbers on screen as a CSV for the picked range', async () => {
    renderWithTheme(<DashboardScreen />);
    await screen.findByTestId('kpi-total');
    fireEvent.press(screen.getByTestId('dashboard-range-all'));
    await press('dashboard-share');
    const [uri, text] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0];
    expect(uri).toBe('file:///cache/crm-dashboard.csv');
    const lines = String(text).split('\r\n');
    expect(lines[0]).toContain('Range,Section,Item,Lead type,Value');
    expect(lines).toContain('All time,Key numbers,Total Leads,,3');
    expect(lines.some((line) => line.endsWith(',Won,Venue,1'))).toBe(true);
    expect(lines.some((line) => line.endsWith(',High,,2'))).toBe(true);
    expect(lines.some((line) => line.endsWith(',DJ,,2'))).toBe(true);
  });

  it('says when the phone cannot share, or the file could not be made', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValue(false);
    renderWithTheme(<DashboardScreen />);
    await screen.findByTestId('kpi-total');
    await press('dashboard-share');
    expect(screen.getByTestId('dashboard-share-error')).toHaveTextContent(
      /This phone cannot share files/,
    );
    (Sharing.isAvailableAsync as jest.Mock).mockRejectedValue(new Error('no storage'));
    await press('dashboard-share');
    expect(
      within(screen.getByTestId('dashboard-share-error')).getByText(
        'Could not download this dashboard. Please try again.',
      ),
    ).toBeOnTheScreen();
  });

  it('has nothing to share until the numbers are read, and reads them again when pulled down', async () => {
    serve(new Error('Server down'));
    renderWithTheme(<DashboardScreen />);
    expect(await screen.findByText('Server down')).toBeOnTheScreen();
    expect(screen.getByTestId('dashboard-share')).toBeDisabled();
    serve();
    await act(async () =>
      screen.getByTestId('dashboard-scroll').props.refreshControl.props.onRefresh(),
    );
    expect(await screen.findByTestId('kpi-total')).toBeOnTheScreen();
    expect(screen.getByTestId('dashboard-share')).not.toBeDisabled();
  });
});
