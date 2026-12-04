import { act, fireEvent, renderHook, screen, waitFor } from '@testing-library/react-native';

import {
  trackCallLogged,
  trackFollowupScheduled,
  trackLeadSaved,
  trackLeadsConverted,
  trackMessageLogged,
  trackQualityScoreViewed,
  trackTaskCompleted,
} from '@/features/analytics/crmEvents';
import { saveLead } from '@/features/leads/editor/saveLead';
import { useLeadEditorFlow } from '@/features/leads/editor/useLeadEditorFlow';
import type { LeadFormValues } from '@/features/leads/editor/values';
import { gqlRequest } from '@/services/graphql.client';
import { trackProductEvent } from '@/services/product-analytics';
import { renderWithTheme } from '@/test-utils';
import { AddNoteScreen } from '../lead/AddNoteScreen';
import { LeadDetailScreen } from '../lead/LeadDetailScreen';
import { AddReminderScreen } from '../reminders/AddReminderScreen';
import { ReminderRow } from '../reminders/ReminderRow';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/features/leads/editor/saveLead', () => ({ saveLead: jest.fn() }));
const mockNav = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  push: jest.fn(),
  dispatch: jest.fn(),
  setParams: jest.fn(),
  canGoBack: jest.fn(() => true),
  setOptions: jest.fn(),
};
let mockRouteParams: Record<string, unknown> = {};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNav,
  useRoute: () => ({ params: mockRouteParams }),
  useFocusEffect: (fn: () => void) =>
    jest.requireActual<typeof import('react')>('react').useEffect(fn, [fn]),
  StackActions: { replace: (name: string, params: unknown) => ({ type: 'REPLACE', name, params }) },
}));

/** The CRM's business events: sent where the action happens, naming the lead and never what was written. */

const request = jest.mocked(gqlRequest);
const track = jest.mocked(trackProductEvent);
const lead = { entity_type: 'VENUE_LEAD', entity_id: 'v1' };

beforeEach(() => {
  jest.clearAllMocks();
  mockRouteParams = {};
});

describe('crmEvents', () => {
  it('names a created lead with its stage, and an assignee only when there is one', () => {
    trackLeadSaved('VENUE_LEAD', 'v1', true, null, { lead_status: 'New', assigned_to: '' });
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('crm_lead_created', {
      micro: lead,
      properties: { status: 'New' },
    });
    trackLeadSaved('VENUE_LEAD', 'v1', true, null, { lead_status: 'New', assigned_to: 'staff-1' });
    expect(track).toHaveBeenLastCalledWith('crm_lead_assigned', {
      micro: lead,
      properties: { unassigned: false },
    });
  });

  it('sends a status change and a reassignment on an edit, and nothing when neither changed', () => {
    const before = { lead_status: 'New', assigned_to: 'staff-1' };
    trackLeadSaved('VENUE_LEAD', 'v1', false, before, before);
    expect(track).not.toHaveBeenCalled();
    trackLeadSaved('VENUE_LEAD', 'v1', false, before, {
      lead_status: 'Contacted',
      assigned_to: '',
    });
    expect(track).toHaveBeenCalledWith('crm_lead_status_changed', {
      micro: lead,
      properties: { from: 'New', to: 'Contacted' },
    });
    expect(track).toHaveBeenCalledWith('crm_lead_assigned', {
      micro: lead,
      properties: { unassigned: true },
    });
    // Never the assignee's id or name.
    expect(JSON.stringify(track.mock.calls)).not.toContain('staff-1');
  });

  it('reads a value that is not text as empty, and sends nothing to compare against without a before', () => {
    trackLeadSaved('VENUE_LEAD', 'v1', false, null, { lead_status: 3 });
    expect(track).not.toHaveBeenCalled();
    trackLeadSaved('HOST_LEAD', 'h1', false, { lead_status: null }, { lead_status: 'Won' });
    expect(track).toHaveBeenCalledWith(
      'crm_lead_status_changed',
      expect.objectContaining({ properties: { from: '', to: 'Won' } }),
    );
  });

  it('sends a conversion for leads moved to another type, only when some moved', () => {
    trackLeadsConverted('COMMUNITY_LEAD', 'VENUE_LEAD', 0);
    expect(track).not.toHaveBeenCalled();
    trackLeadsConverted('COMMUNITY_LEAD', 'VENUE_LEAD', 2);
    expect(track).toHaveBeenCalledWith('crm_lead_converted', {
      micro: { entity_type: 'COMMUNITY_LEAD' },
      properties: { to: 'VENUE_LEAD', count: 2 },
    });
  });

  it('logs calls, messages, tasks, follow-ups and quality views by lead and kind only', () => {
    trackCallLogged('VENUE_LEAD', 'v1', 'device', 'COMPLETED');
    expect(track).toHaveBeenLastCalledWith('crm_call_logged', {
      micro: lead,
      properties: { source: 'device', outcome: 'COMPLETED' },
    });
    trackCallLogged(null, null, 'manual');
    expect(track).toHaveBeenLastCalledWith('crm_call_logged', {
      micro: {},
      properties: { source: 'manual' },
    });
    trackMessageLogged('VENUE_LEAD', 'v1', 'email');
    expect(track).toHaveBeenLastCalledWith('crm_message_logged', {
      micro: lead,
      properties: { channel: 'email' },
    });
    trackTaskCompleted('GENERAL', null);
    expect(track).toHaveBeenLastCalledWith('crm_task_completed', {
      micro: { entity_type: 'GENERAL' },
    });
    trackFollowupScheduled(null, null, 'reminder');
    expect(track).toHaveBeenLastCalledWith('crm_followup_scheduled', {
      micro: {},
      properties: { source: 'reminder' },
    });
    trackQualityScoreViewed('VENUE_LEAD', 'v1', 'quick_view');
    expect(track).toHaveBeenLastCalledWith('crm_quality_score_viewed', {
      micro: lead,
      properties: { where: 'quick_view' },
    });
  });
});

describe('at their call sites', () => {
  it('a lead page sends crm_lead_viewed as it opens', () => {
    mockRouteParams = { kind: 'VENUE_LEAD', id: 'v1' };
    request.mockReturnValue(new Promise(() => undefined));
    renderWithTheme(<LeadDetailScreen />);
    expect(track).toHaveBeenCalledWith('crm_lead_viewed', { micro: lead });
  });

  it('a saved reminder is a scheduled follow-up for its lead', async () => {
    mockRouteParams = { kind: 'VENUE_LEAD', id: 'v1', title: 'Call back' };
    request.mockResolvedValue({ createCrmReminder: { id: 'r1' } } as never);
    renderWithTheme(<AddReminderScreen />);
    fireEvent.press(screen.getByTestId('reminder-save'));
    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
    expect(track).toHaveBeenCalledWith('crm_followup_scheduled', {
      micro: lead,
      properties: { source: 'reminder' },
    });
  });

  it('a reminder that failed to save sends nothing', async () => {
    mockRouteParams = { title: 'Call back' };
    request.mockRejectedValue(new Error('offline'));
    renderWithTheme(<AddReminderScreen />);
    await act(async () => fireEvent.press(screen.getByTestId('reminder-save')));
    expect(track).not.toHaveBeenCalled();
  });

  it('a saved note is a logged message, without its text', async () => {
    mockRouteParams = { kind: 'VENUE_LEAD', id: 'v1' };
    request.mockResolvedValue({ addCrmNote: { id: 'n1' } } as never);
    renderWithTheme(<AddNoteScreen />);
    fireEvent.changeText(screen.getByTestId('note-body'), 'Owner agreed to a trial on Friday');
    fireEvent.press(screen.getByTestId('note-save'));
    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
    expect(track).toHaveBeenCalledWith('crm_message_logged', {
      micro: lead,
      properties: { channel: 'note' },
    });
    expect(JSON.stringify(track.mock.calls)).not.toContain('trial');
  });

  it('ticking a pending reminder off completes a task; ticking a done one back does not', async () => {
    request.mockResolvedValue({ toggleCrmReminder: { id: 'r1' } } as never);
    const reminder = {
      id: 'r1',
      entity_type: 'VENUE_LEAD',
      lead_id: 'v1',
      title: 'Call',
      due_at: new Date().toISOString(),
      status: 'PENDING',
    };
    const { rerender } = renderWithTheme(<ReminderRow reminder={reminder} onChanged={jest.fn()} />);
    await act(async () => fireEvent.press(screen.getByTestId('reminder-toggle-r1')));
    expect(track).toHaveBeenCalledWith('crm_task_completed', { micro: lead });
    track.mockClear();
    rerender(<ReminderRow reminder={{ ...reminder, status: 'DONE' }} onChanged={jest.fn()} />);
    await act(async () => fireEvent.press(screen.getByTestId('reminder-toggle-r1')));
    expect(track).not.toHaveBeenCalled();
  });

  it('the lead editor sends created, then a status change against what the last save held', async () => {
    jest.mocked(saveLead).mockResolvedValue('v9');
    const { result } = renderHook(() => useLeadEditorFlow('VENUE_LEAD', null));
    const opened = { lead_status: 'New', assigned_to: '' } as unknown as LeadFormValues;
    await act(async () => result.current.submitAndContinue({ ...opened }, opened));
    expect(track).toHaveBeenCalledWith('crm_lead_created', {
      micro: { entity_type: 'VENUE_LEAD', entity_id: 'v9' },
      properties: { status: 'New' },
    });
    track.mockClear();
    const contacted = { ...opened, lead_status: 'Contacted' } as LeadFormValues;
    await act(async () => result.current.submit(contacted, opened));
    expect(track).toHaveBeenCalledWith(
      'crm_lead_status_changed',
      expect.objectContaining({ properties: { from: 'New', to: 'Contacted' } }),
    );
  });

  it('an edit opened on a lead compares with what the form opened with', async () => {
    jest.mocked(saveLead).mockResolvedValue('v1');
    const { result } = renderHook(() => useLeadEditorFlow('VENUE_LEAD', 'v1'));
    const opened = { lead_status: 'New', assigned_to: 'a' } as unknown as LeadFormValues;
    await act(async () =>
      result.current.submit({ ...opened, assigned_to: 'b' } as LeadFormValues, opened),
    );
    expect(track).toHaveBeenCalledWith('crm_lead_assigned', {
      micro: lead,
      properties: { unassigned: false },
    });
    expect(mockNav.goBack).toHaveBeenCalled();
  });
});
