import { AccessibilityInfo, Text } from 'react-native';
import { act, screen, waitFor, within } from '@testing-library/react-native';

import { ListSection } from '@/components/mobile/ListSection';
import { IDLE_CALL, type CallSetup } from '@/features/calls/callLine';
import type { CallLine } from '@/features/calls/useCallLine';
import { renderWithTheme } from '@/test-utils';
import { CallMotion } from '../call/CallMotion';
import { LiveCallSection } from '../call/LiveCallSection';

jest.mock('crm-telephony', () => ({ CrmTelephony: null }));

/** Whose phone rings when, the ripple and the talking badge, and a call coming in — the portal's call stage. */

const SETUP: CallSetup = {
  configured: true,
  missing: [],
  from_number: '+918065000000',
  agent_number: '+919811000009',
  recording_enabled: true,
  live_transcription: true,
  can_configure: false,
};
const line = (over: Partial<CallLine> = {}): CallLine => ({
  ...IDLE_CALL,
  logId: 'log1',
  live: true,
  starting: false,
  busy: null,
  start: jest.fn(async () => undefined),
  control: jest.fn(async () => true),
  ...over,
});
const section = (over: Partial<CallLine>) =>
  renderWithTheme(<LiveCallSection call={line(over)} setup={SETUP} to="9811000001" />);
const motionOn = () =>
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);

afterEach(() => jest.restoreAllMocks());

describe('CallMotion', () => {
  it('ripples while a phone rings once the phone allows motion', async () => {
    motionOn();
    renderWithTheme(<CallMotion motion="ringing" />);
    expect(
      await screen.findByTestId('call-motion-ripple', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it('keeps still with reduce motion on, while talking and once the call is over', async () => {
    const reduce = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const { rerender } = renderWithTheme(<CallMotion motion="ringing" />);
    await waitFor(() => expect(reduce).toHaveBeenCalled());
    expect(screen.queryByTestId('call-motion-ripple', { includeHiddenElements: true })).toBeNull();

    motionOn();
    rerender(<CallMotion motion="talking" />);
    expect(screen.queryByTestId('call-motion-ripple', { includeHiddenElements: true })).toBeNull();
    rerender(<CallMotion motion="still" />);
    expect(screen.queryByTestId('call-motion-ripple', { includeHiddenElements: true })).toBeNull();
  });
});

describe('LiveCallSection — call phases', () => {
  it('says the agent’s phone rings first, and keeps Mute off until both are on the line', async () => {
    motionOn();
    section({ status: 'RINGING', phase: 'AGENT_RINGING', direction: 'OUTBOUND' });
    expect(
      screen.getByText('Your phone is ringing. Pick up and the contact is dialled.'),
    ).toBeOnTheScreen();
    expect(
      await screen.findByTestId('call-motion-ripple', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('call-mute')).toBeDisabled();
    expect(screen.getByTestId('call-duration')).toHaveTextContent('Duration 0:00');
    expect(screen.queryByTestId('call-recording')).toBeNull();
  });

  it('reads Connecting while the contact has picked up and the agent is being joined in', () => {
    section({ status: 'IN_PROGRESS', phase: 'LEAD_RINGING' });
    expect(screen.getByText('Connecting…')).toBeOnTheScreen();
    expect(screen.queryByTestId('call-recording')).toBeNull();
  });

  it('is in call, recorded, with Mute on once both are on the line', () => {
    section({ status: 'IN_PROGRESS', phase: 'CONNECTED', answeredAt: new Date().toISOString() });
    expect(screen.getByText('In call')).toBeOnTheScreen();
    expect(screen.getByTestId('call-mute')).toBeEnabled();
    expect(screen.getByTestId('call-recording')).toBeOnTheScreen();
  });
});

describe('LiveCallSection — a call coming in', () => {
  it('runs from the caller to our line and says to answer on the phone', () => {
    section({ status: 'RINGING', direction: 'INBOUND' });
    const stage = within(screen.getByTestId('call-stage'));
    expect(stage.getByText('Incoming call')).toBeOnTheScreen();
    expect(stage.getByTestId('call-incoming-note')).toHaveTextContent(/Answer on your phone/);
    const numbers = stage.getAllByText(/^\+?\d+$/).map((n) => n.props.children);
    expect(numbers).toEqual(['9811000001', '+918065000000']);
  });

  it('drops the note once the call is answered', () => {
    section({ status: 'IN_PROGRESS', phase: 'CONNECTED', direction: 'INBOUND' });
    expect(screen.queryByTestId('call-incoming-note')).toBeNull();
    expect(screen.getByText('In call')).toBeOnTheScreen();
  });

  it('shows no number of ours when the carrier names none', () => {
    renderWithTheme(
      <LiveCallSection
        call={line({ status: 'RINGING', direction: 'INBOUND' })}
        setup={null}
        to="9811000001"
      />,
    );
    expect(screen.getByText('9811000001')).toBeOnTheScreen();
  });
});

describe('ListSection', () => {
  it('puts a hairline between rows, none before the first, so the card holds every row', async () => {
    renderWithTheme(
      <ListSection title="Leads">
        <Text>One</Text>
        <Text>Two</Text>
        <Text>Three</Text>
      </ListSection>,
    );
    await act(async () => undefined);
    expect(screen.getAllByTestId('list-section-divider')).toHaveLength(2);
  });
});
