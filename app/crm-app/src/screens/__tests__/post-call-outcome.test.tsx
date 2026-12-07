import type { ReactElement } from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { CrmAppAddNoteDocument } from '@/graphql/leads';
import { CrmAppLeadStatusDocument, CrmAppSetLeadStatusDocument } from '@/graphql/leadStages';
import { gqlRequest } from '@/services/graphql.client';
import { syncDeviceCalls } from '@/services/call-sync';
import { renderWithTheme } from '@/test-utils';
import { useFeaturesStore } from '@/stores/features.store';
import { usePostCallStore } from '@/stores/postCall.store';
import { PostCallScreen } from '../post-call/PostCallScreen';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));
jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));
jest.mock('@/services/call-sync', () => ({ syncDeviceCalls: jest.fn() }));
const mockNav = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  canGoBack: jest.fn(() => true),
  setOptions: jest.fn(),
};
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));

const request = gqlRequest as jest.Mock;
const ended = {
  number: '9811000001',
  direction: 'OUTBOUND' as const,
  answered: true,
  startedAt: 0,
  endedAt: 60_000,
  entityType: 'HOST_LEAD',
  leadId: 'h1',
  leadName: 'Asha Yoga',
};
const PIPELINE = ['New', 'Contacted', 'Follow-up', 'Negotiation', 'Won', 'Lost'];
/** The lead's stages as the server answers them: those before `at` not allowed. */
const statusOf = (at: string) => {
  const index = PIPELINE.indexOf(at);
  return {
    crmLeadStatus: {
      lead_status: at,
      stages: PIPELINE.map((name, i) => ({
        name,
        outcome: name === 'Won' ? 'WON' : name === 'Lost' ? 'LOST' : 'OPEN',
        allowed: i >= index,
      })),
    },
  };
};

/** Answers each operation; the status read and both saves can be swapped per test. */
function serve({
  status = async () => statusOf('New'),
  move = async () => ({ setCrmLeadStatus: { lead_status: 'x' } }),
  note = async () => ({ addCrmManualLog: { id: 'n1' } }),
}: Partial<Record<'status' | 'move' | 'note', () => Promise<unknown>>> = {}) {
  request.mockImplementation((doc: unknown) => {
    if (doc === CrmAppLeadStatusDocument) return status();
    if (doc === CrmAppSetLeadStatusDocument) return move();
    if (doc === CrmAppAddNoteDocument) return note();
    throw new Error('unexpected operation');
  });
}
const callsTo = (doc: unknown) => request.mock.calls.filter(([d]) => d === doc);
const chip = (name: string) => screen.getByTestId(`post-call-status-${name}`);

beforeEach(() => {
  jest.clearAllMocks();
  mockNav.canGoBack.mockReturnValue(true);
  useFeaturesStore.setState({ autoLog: true });
  (syncDeviceCalls as jest.Mock).mockResolvedValue({ failed: false, logged: 0 });
  usePostCallStore.setState({ pending: ended });
});

describe('the lead’s stage after a call', () => {
  it('picks Contacted for a lead still New, as a single choice', async () => {
    serve();
    renderWithTheme(<PostCallScreen />);
    expect(await screen.findByTestId('post-call-status-Contacted')).toHaveProp(
      'aria-checked',
      true,
    );
    expect(chip('New')).toHaveProp('aria-checked', false);
    expect(screen.getByLabelText('Lead Status')).toHaveProp('role', 'radiogroup');
    fireEvent.press(chip('Negotiation'));
    expect(chip('Negotiation')).toHaveProp('aria-checked', true);
    expect(chip('Contacted')).toHaveProp('aria-checked', false);
  });

  it('keeps a lead further along in its own stage, the earlier ones greyed out and not pickable', async () => {
    serve({ status: async () => statusOf('Follow-up') });
    renderWithTheme(<PostCallScreen />);
    expect(await screen.findByTestId('post-call-status-Follow-up')).toHaveProp(
      'aria-checked',
      true,
    );
    expect(chip('New')).toHaveProp('aria-disabled', true);
    expect(chip('Contacted')).toHaveProp('aria-disabled', true);
    expect(chip('Won')).toHaveProp('aria-disabled', false);
    fireEvent.press(chip('Contacted'));
    expect(chip('Follow-up')).toHaveProp('aria-checked', true);
  });

  it('says it is loading the stages until they arrive', async () => {
    let answer: (value: unknown) => void = () => undefined;
    serve({ status: () => new Promise((resolve) => (answer = resolve)) });
    renderWithTheme(<PostCallScreen />);
    expect(screen.getByTestId('post-call-status-loading')).toBeOnTheScreen();
    await act(async () => answer(statusOf('New')));
    expect(screen.queryByTestId('post-call-status-loading')).toBeNull();
  });
});

describe('saving', () => {
  it('moves the lead, saves the note and closes', async () => {
    serve();
    renderWithTheme(<PostCallScreen />);
    fireEvent.press(await screen.findByTestId('post-call-status-Follow-up'));
    fireEvent.changeText(screen.getByTestId('post-call-note'), ' Visiting the studio on Friday ');
    fireEvent.press(screen.getByTestId('post-call-save'));
    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
    expect(callsTo(CrmAppSetLeadStatusDocument)[0][1]).toEqual({
      entity_type: 'HOST_LEAD',
      id: 'h1',
      lead_status: 'Follow-up',
    });
    expect(callsTo(CrmAppAddNoteDocument)[0][1]).toEqual({
      input: {
        entity_type: 'HOST_LEAD',
        entity_id: 'h1',
        summary: null,
        body_html: '<p>Visiting the studio on Friday</p>',
        body_text: 'Visiting the studio on Friday',
      },
    });
    expect(usePostCallStore.getState().pending).toBeNull();
  });

  it('writes nothing it does not need: the same stage and no note just close', async () => {
    serve({ status: async () => statusOf('Negotiation') });
    renderWithTheme(<PostCallScreen />);
    await screen.findByTestId('post-call-status-Negotiation');
    fireEvent.press(screen.getByTestId('post-call-save'));
    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
    expect(callsTo(CrmAppSetLeadStatusDocument)).toHaveLength(0);
    expect(callsTo(CrmAppAddNoteDocument)).toHaveLength(0);
  });

  it('shows why a save was refused and stays open to try again', async () => {
    serve({
      move: async () => {
        throw new Error('A lead only moves forward.');
      },
    });
    renderWithTheme(<PostCallScreen />);
    await screen.findByTestId('post-call-status-Contacted');
    fireEvent.press(screen.getByTestId('post-call-save'));
    expect(await screen.findByTestId('post-call-error')).toHaveTextContent(
      'A lead only moves forward.',
    );
    expect(mockNav.goBack).not.toHaveBeenCalled();
    expect(callsTo(CrmAppAddNoteDocument)).toHaveLength(0);
  });

  it('still saves the note when the stages could not be read, and reads them again on retry', async () => {
    let fail = true;
    serve({
      status: async () => {
        if (fail) throw new Error('Network down');
        return statusOf('New');
      },
    });
    renderWithTheme(<PostCallScreen />);
    expect(await screen.findByTestId('post-call-status-failed')).toHaveTextContent(/Network down/);
    expect(screen.queryByTestId('post-call-status-New')).toBeNull();
    fail = false;
    fireEvent.press(screen.getByTestId('post-call-status-failed-retry'));
    expect(await screen.findByTestId('post-call-status-Contacted')).toHaveProp(
      'aria-checked',
      true,
    );
  });

  it('saves only the note while the stages are unknown', async () => {
    serve({
      status: async () => {
        throw new Error('Network down');
      },
    });
    renderWithTheme(<PostCallScreen />);
    await screen.findByTestId('post-call-status-failed');
    fireEvent.changeText(screen.getByTestId('post-call-note'), 'Call back next week');
    fireEvent.press(screen.getByTestId('post-call-save'));
    await waitFor(() => expect(mockNav.goBack).toHaveBeenCalled());
    expect(callsTo(CrmAppSetLeadStatusDocument)).toHaveLength(0);
    expect(callsTo(CrmAppAddNoteDocument)).toHaveLength(1);
  });

  it('opens the lead from the screen', async () => {
    serve();
    renderWithTheme(<PostCallScreen />);
    fireEvent.press(await screen.findByTestId('post-call-open'));
    expect(mockNav.navigate).toHaveBeenCalledWith('LeadDetail', { kind: 'HOST_LEAD', id: 'h1' });
  });
});

describe('the call itself', () => {
  it('opens before the call reaches the app: an unknown caller, and nothing to move', async () => {
    usePostCallStore.setState({ pending: null });
    renderWithTheme(<PostCallScreen />);
    expect(screen.getByText('Call with Unknown number')).toBeOnTheScreen();
    expect(screen.queryByTestId('post-call-outcome')).toBeNull();
    await waitFor(() => expect(syncDeviceCalls).toHaveBeenCalled());
  });

  it('names the number when the lead has no name', async () => {
    serve();
    usePostCallStore.setState({ pending: { ...ended, leadName: undefined } });
    renderWithTheme(<PostCallScreen />);
    expect(screen.getByText('Call with 9811000001')).toBeOnTheScreen();
    expect(await screen.findByTestId('post-call-open')).toHaveTextContent(/9811000001/);
  });

  it('says it will try again when saving the call to the CRM fails', async () => {
    serve();
    (syncDeviceCalls as jest.Mock).mockRejectedValue(new Error('offline'));
    renderWithTheme(<PostCallScreen />);
    expect(await screen.findByText(/tries again by itself/)).toBeOnTheScreen();
  });
});

describe('closing, so the screen never gets stuck', () => {
  const headerClose = () => {
    const options = mockNav.setOptions.mock.calls.at(-1)?.[0] as {
      headerRight: () => ReactElement;
      headerBackVisible: boolean;
    };
    expect(options.headerBackVisible).toBe(false);
    return options.headerRight;
  };

  it('closes from the X in the header and clears the call', async () => {
    serve();
    renderWithTheme(<PostCallScreen />);
    await screen.findByTestId('post-call-status-Contacted');
    const HeaderRight = headerClose();
    renderWithTheme(<HeaderRight />);
    fireEvent.press(screen.getByLabelText('Close'));
    expect(usePostCallStore.getState().pending).toBeNull();
    expect(mockNav.goBack).toHaveBeenCalled();
  });

  it('closes from the button at the bottom to Home when there is nothing to go back to', async () => {
    serve();
    mockNav.canGoBack.mockReturnValue(false);
    renderWithTheme(<PostCallScreen />);
    await screen.findByTestId('post-call-status-Contacted');
    fireEvent.press(screen.getByTestId('post-call-close'));
    expect(mockNav.navigate).toHaveBeenCalledWith('Tabs', { screen: 'Home' });
  });

  it('clears the call when the screen is left any other way (the back button)', async () => {
    serve();
    const view = renderWithTheme(<PostCallScreen />);
    await screen.findByTestId('post-call-status-Contacted');
    view.unmount();
    expect(usePostCallStore.getState().pending).toBeNull();
  });
});
