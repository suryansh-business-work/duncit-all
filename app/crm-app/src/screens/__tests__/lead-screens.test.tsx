import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { gqlRequest } from '@/services/graphql.client';
import { renderWithTheme } from '@/test-utils';
import { LeadDetailScreen } from '../lead/LeadDetailScreen';
import { AddNoteScreen } from '../lead/AddNoteScreen';
import { AddReminderScreen } from '../reminders/AddReminderScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
// The hero and overview cards have their own tests; here the page around them is under test.
jest.mock('../lead/tabs/LeadOverviewDetails', () => ({ LeadOverviewDetails: () => null }));
jest.mock('../lead/tabs/AskAiTab', () => ({ AskAiTab: () => null }));
const mockNav = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  canGoBack: jest.fn(() => true),
  setOptions: jest.fn(),
};
let mockRouteParams: Record<string, unknown> = {};
/** What the page does each time it comes to the front, as the navigator would run it. */
let mockFocus: () => void = () => undefined;
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockRouteParams }),
  useFocusEffect: (fn: () => void) => {
    mockFocus = fn;
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]);
  },
}));

const request = gqlRequest as jest.Mock;

const venue = {
  id: 'v1',
  name: 'Smash Arena',
  city: 'Pune',
  lead_status: 'Contacted',
  priority: 'High',
  assigned_to: 'Asha',
  next_follow_up_date: null,
  services_offered: [{ service: 'Catering' }, { service: 'DJ' }],
  instagram_link: 'https://instagram.com/smash',
  social_links: [{ url: 'https://facebook.com/smash' }],
  linked_hosts: [{ id: 'h1' }],
  contacts: [
    {
      name: 'Rohit',
      role: 'Owner',
      mobile_number: '9811000001',
      whatsapp_number: null,
      email: 'rohit@cafe.in',
    },
  ],
  activity_log: [
    {
      id: 'n1',
      type: 'NOTE',
      summary: 'Visited',
      body_text: 'Liked the turf',
      created_at: '2026-11-20T10:00:00.000Z',
      is_deleted: false,
    },
  ],
};

const commLog = {
  id: 'c1',
  type: 'CALL',
  direction: 'INBOUND',
  status: 'COMPLETED',
  subject: '',
  contact_name: 'Rohit',
  contact_value: '9811000001',
  duration_seconds: 134,
  recording_url: '',
  transcript: 'Agent: Hello',
  transcript_status: 'READY',
  summary: {
    status: 'READY',
    text: 'Wants Sunday slots',
    key_points: ['Budget 5k'],
    follow_ups: [],
  },
  created_at: '2026-11-24T10:00:00.000Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = { kind: 'VENUE_LEAD', id: 'v1' };
});

describe('LeadDetailScreen', () => {
  it('titles the screen with the lead and shows the venue page’s tabs, as the portal orders them', async () => {
    request.mockResolvedValue({ venue });
    renderWithTheme(<LeadDetailScreen />);
    expect(await screen.findByText('Contacts (1)')).toBeOnTheScreen();
    expect(mockNav.setOptions).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Smash Arena' }),
    );
    expect(request.mock.calls[0][1]).toMatchObject({ id: 'v1', venue: true, host: false });
    const tabs = screen.getAllByTestId(/^lead-tab-/).map((tab) => tab.props.testID);
    expect(tabs).toEqual(
      [
        'overview',
        'quality',
        'nearby',
        'strategic-network',
        'contacts',
        'commercial',
        'social',
        'services',
        'media',
        'verification',
        'external-surveys',
        'survey',
        'website',
        'reminders',
        'linked-hosts',
        'custom-fields',
        'manual-logs',
        'campaigns',
        'communications',
        'meetings',
        'chats',
        'ask-ai',
      ].map((key) => `lead-tab-${key}`),
    );
    expect(screen.getByText('Logos & Images')).toBeOnTheScreen();
    expect(screen.getByText('Ask AI')).toBeOnTheScreen();
    // The portal's counts on the tabs that list something.
    expect(screen.getByText('Services (2)')).toBeOnTheScreen();
    expect(screen.getByText('Social (2)')).toBeOnTheScreen();
    expect(screen.getByText('Linked Hosts (1)')).toBeOnTheScreen();
  });

  it('counts nothing as 0 on a lead that has none', async () => {
    request.mockResolvedValue({
      venue: {
        ...venue,
        services_offered: [],
        instagram_link: null,
        social_links: [],
        linked_hosts: [],
      },
    });
    renderWithTheme(<LeadDetailScreen />);
    expect(await screen.findByText('Services (0)')).toBeOnTheScreen();
    expect(screen.getByText('Social (0)')).toBeOnTheScreen();
    expect(screen.getByText('Linked Hosts (0)')).toBeOnTheScreen();
  });

  it('gives a host lead Plans & Timeline, and no Commercial or Linked hosts', async () => {
    mockRouteParams = { kind: 'HOST_LEAD', id: 'h1' };
    request.mockResolvedValue({ host: { ...venue, id: 'h1', name: 'Run Club' } });
    renderWithTheme(<LeadDetailScreen />);
    expect(await screen.findByText('Plans & Timeline')).toBeOnTheScreen();
    expect(screen.queryByText('Commercial')).toBeNull();
    expect(screen.queryByTestId('lead-tab-linked-hosts')).toBeNull();
  });

  it('gives an ecomm lead a Survey after its images, and no Social or Website tab', async () => {
    mockRouteParams = { kind: 'ECOMM_LEAD', id: 'e1' };
    request.mockResolvedValue({ ecomm: { ...venue, id: 'e1', name: 'Kraft Co' } });
    renderWithTheme(<LeadDetailScreen />);
    expect(await screen.findByText('Custom Fields')).toBeOnTheScreen();
    const tabs = screen.getAllByTestId(/^lead-tab-/).map((tab) => tab.props.testID);
    expect(tabs).toEqual(
      [
        'overview',
        'quality',
        'nearby',
        'contacts',
        'services',
        'media',
        'verification',
        'external-surveys',
        'survey',
        'custom-fields',
        'reminders',
        'manual-logs',
        'campaigns',
        'communications',
        'meetings',
        'chats',
        'ask-ai',
      ].map((key) => `lead-tab-${key}`),
    );
  });

  it('opens Note and Follow-up for this lead from the bottom bar, and Edit from the header', async () => {
    request.mockResolvedValue({ venue });
    renderWithTheme(<LeadDetailScreen />);
    fireEvent.press(await screen.findByTestId('lead-add-note'));
    expect(mockNav.navigate).toHaveBeenCalledWith('AddNote', {
      kind: 'VENUE_LEAD',
      id: 'v1',
      name: 'Smash Arena',
    });
    fireEvent.press(screen.getByTestId('lead-add-reminder'));
    expect(mockNav.navigate).toHaveBeenCalledWith('AddReminder', {
      kind: 'VENUE_LEAD',
      id: 'v1',
      name: 'Smash Arena',
    });
    // Edit is the header's button: the page hands it to the navigator with the lead's name.
    const options = mockNav.setOptions.mock.calls.at(-1)?.[0] as {
      title: string;
      headerRight: () => ReactElement;
    };
    expect(options.title).toBe('Smash Arena');
    renderWithTheme(options.headerRight());
    fireEvent.press(screen.getByTestId('lead-edit'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadEditor', { kind: 'VENUE_LEAD', id: 'v1' });
  });

  it('keeps Call, WhatsApp and Email for the primary contact on every tab, off without the detail', async () => {
    request.mockResolvedValue({ venue });
    renderWithTheme(<LeadDetailScreen />);
    fireEvent.press(await screen.findByTestId('lead-tab-contacts'));
    fireEvent.press(screen.getByTestId('lead-action-call'));
    fireEvent.press(screen.getByTestId('lead-call-options-call'));
    expect(mockNav.navigate).toHaveBeenCalledWith('Call', {
      kind: 'VENUE_LEAD',
      id: 'v1',
      to: '9811000001',
      leadName: 'Smash Arena',
      contactName: 'Smash Arena',
    });
    expect(screen.getByTestId('lead-action-email')).toBeEnabled();
    // The contact has no WhatsApp number, but WhatsApp falls back to the mobile.
    expect(screen.getByTestId('lead-action-whatsapp')).toBeEnabled();
  });

  it('opens on the tab its link names, and goes to the tab a new link to it names', async () => {
    request.mockImplementation(async (_doc: unknown, vars: { filter?: unknown }) =>
      vars.filter ? { crmReminders: [] } : { venue },
    );
    mockRouteParams = { kind: 'VENUE_LEAD', id: 'v1', tab: 'reminders' };
    const view = renderWithTheme(<LeadDetailScreen />);
    expect(await screen.findByTestId('lead-tab-reminders')).toBeSelected();
    expect(await screen.findByText('No reminders.')).toBeOnTheScreen();
    mockRouteParams = { kind: 'VENUE_LEAD', id: 'v1', tab: 'contacts' };
    view.rerender(<LeadDetailScreen />);
    expect(screen.getByTestId('lead-tab-contacts')).toBeSelected();
    // A tab this kind of lead does not have is the Overview.
    mockRouteParams = { kind: 'VENUE_LEAD', id: 'v1', tab: 'plans' };
    view.rerender(<LeadDetailScreen />);
    expect(screen.getByTestId('lead-tab-overview')).toBeSelected();
  });

  it('reads the open tab again when the page comes back to the front, not the first time', async () => {
    const titles = ['Call back'];
    request.mockImplementation(async (_doc: unknown, vars: { filter?: unknown }) =>
      vars.filter
        ? {
            crmReminders: titles.map((title, i) => ({
              id: `r${i}`,
              entity_type: 'VENUE_LEAD',
              lead_id: 'v1',
              title,
              due_at: '2026-12-10T10:00:00.000Z',
              notes: null,
              status: 'PENDING',
            })),
          }
        : { venue },
    );
    mockRouteParams = { kind: 'VENUE_LEAD', id: 'v1', tab: 'reminders' };
    renderWithTheme(<LeadDetailScreen />);
    expect(await screen.findByText('Call back')).toBeOnTheScreen();
    const reads = () => request.mock.calls.filter(([, vars]) => vars.filter).length;
    expect(reads()).toBe(1);
    // Back from Follow-up: the reminder added there is in the list.
    titles.push('Send the menu');
    act(() => mockFocus());
    expect(await screen.findByText('Send the menu')).toBeOnTheScreen();
    expect(reads()).toBe(2);
  });

  it('hides the bottom bar on Ask AI, whose composer sits at the bottom', async () => {
    request.mockResolvedValue({ venue });
    renderWithTheme(<LeadDetailScreen />);
    fireEvent.press(await screen.findByTestId('lead-tab-ask-ai'));
    expect(screen.queryByTestId('lead-contact-actions')).toBeNull();
  });

  it('shows calls with their AI summary and transcript on the Communications tab', async () => {
    request.mockImplementation(async (_doc: unknown, vars: { filter?: unknown }) =>
      vars.filter ? { communicationLogs: { total: 1, items: [commLog] } } : { venue },
    );
    renderWithTheme(<LeadDetailScreen />);
    fireEvent.press(await screen.findByTestId('lead-tab-communications'));
    expect(await screen.findByText('Incoming call')).toBeOnTheScreen();
    // The bar stays on this tab too.
    expect(screen.getByTestId('lead-add-note')).toBeOnTheScreen();
    fireEvent.press(screen.getByText('Incoming call'));
    expect(screen.getByText('Wants Sunday slots')).toBeOnTheScreen();
    expect(screen.getByText('Budget 5k')).toBeOnTheScreen();
    expect(screen.getByText('Agent: Hello')).toBeOnTheScreen();
  });

  it('says not found for a link with a kind the CRM does not have', () => {
    mockRouteParams = { kind: 'USER_LEAD', id: 'x' };
    renderWithTheme(<LeadDetailScreen />);
    expect(screen.getByText('This lead was not found.')).toBeOnTheScreen();
  });

  it('offers a retry when the lead cannot be loaded', async () => {
    request.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ venue });
    renderWithTheme(<LeadDetailScreen />);
    fireEvent.press(await screen.findByTestId('state-retry'));
    expect(await screen.findByText('Contacts (1)')).toBeOnTheScreen();
  });
});

describe('AddNoteScreen', () => {
  it('saves the note as the portal’s manual log, escaped, and goes back', async () => {
    mockRouteParams = { kind: 'HOST_LEAD', id: 'h1', name: 'Run Club' };
    request.mockResolvedValue({ addCrmManualLog: { id: 'n9' } });
    renderWithTheme(<AddNoteScreen />);
    fireEvent.changeText(screen.getByTestId('note-body'), 'Call <later>');
    fireEvent.press(screen.getByTestId('note-save'));
    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
    expect(request.mock.calls[0][1]).toEqual({
      input: {
        entity_type: 'HOST_LEAD',
        entity_id: 'h1',
        summary: null,
        body_html: '<p>Call &lt;later&gt;</p>',
        body_text: 'Call <later>',
      },
    });
  });

  it('stays on the form with the reason when saving fails', async () => {
    mockRouteParams = { kind: 'HOST_LEAD', id: 'h1', name: 'Run Club' };
    request.mockRejectedValue(new Error('Access Denied'));
    renderWithTheme(<AddNoteScreen />);
    fireEvent.changeText(screen.getByTestId('note-body'), 'x');
    fireEvent.press(screen.getByTestId('note-save'));
    expect(await screen.findByText('Access Denied')).toBeOnTheScreen();
    expect(mockNav.goBack).not.toHaveBeenCalled();
  });
});

describe('AddReminderScreen', () => {
  it('is due now until another time is picked, with a title and notes of any length', async () => {
    mockRouteParams = {};
    request.mockResolvedValue({ createCrmReminder: { id: 'r3' } });
    const before = Date.now();
    renderWithTheme(<AddReminderScreen />);
    const title = 'x'.repeat(500);
    const notes = 'y'.repeat(5000);
    fireEvent.changeText(screen.getByTestId('reminder-title'), title);
    fireEvent.changeText(screen.getByTestId('reminder-notes'), notes);
    fireEvent.press(screen.getByTestId('reminder-save'));
    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
    const { input } = request.mock.calls[0][1];
    expect(input).toMatchObject({ title, notes });
    const due = new Date(input.due_at).getTime();
    expect(due).toBeGreaterThanOrEqual(before);
    expect(due).toBeLessThanOrEqual(Date.now());
  });

  it('creates a reminder on the lead, due at the chosen time', async () => {
    mockRouteParams = {
      kind: 'VENUE_LEAD',
      id: 'v1',
      name: 'Smash Arena',
      title: 'Call with Smash Arena',
    };
    request.mockResolvedValue({ createCrmReminder: { id: 'r1' } });
    renderWithTheme(<AddReminderScreen />);
    fireEvent.press(screen.getByTestId('reminder-due-hour'));
    const before = Date.now();
    fireEvent.press(screen.getByTestId('reminder-save'));
    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
    const input = request.mock.calls[0][1].input;
    expect(input).toMatchObject({
      entity_type: 'VENUE_LEAD',
      lead_id: 'v1',
      title: 'Call with Smash Arena',
      notes: null,
    });
    expect(new Date(input.due_at).getTime() - before).toBeGreaterThanOrEqual(59 * 60 * 1000);
  });

  it('makes a general reminder when opened without a lead', async () => {
    mockRouteParams = {};
    request.mockResolvedValue({ createCrmReminder: { id: 'r2' } });
    renderWithTheme(<AddReminderScreen />);
    fireEvent.changeText(screen.getByTestId('reminder-title'), 'Team review');
    fireEvent.press(screen.getByTestId('reminder-save'));
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(request.mock.calls[0][1].input).toMatchObject({
      entity_type: 'GENERAL',
      lead_id: null,
      title: 'Team review',
    });
  });
});
