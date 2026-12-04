import { MaterialIcons } from '@expo/vector-icons';
import { Linking } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { renderWithTheme } from '@/test-utils';
import { CallDetails } from '../lead/CallDetails';
import { CommLogItem, type CommLog } from '../lead/CommLogItem';
import { recordingFileName } from '../lead/RecordingPlayer';

jest.mock('@/services/graphql.client', () => ({ gqlRequest: jest.fn() }));

const mockPlayer = {
  play: jest.fn(),
  pause: jest.fn(),
  seekTo: jest.fn().mockResolvedValue(undefined),
};
let mockStatus = { playing: false, currentTime: 0, duration: 0 };
jest.mock('expo-audio', () => ({
  useAudioPlayer: () => mockPlayer,
  useAudioPlayerStatus: () => mockStatus,
}));

/** A call or email on a lead's Activity tab: its row, and for a call the recording and transcript. */

const call = (over: Partial<CommLog> = {}): CommLog => ({
  id: 'c1',
  type: 'CALL',
  direction: 'OUTBOUND',
  status: 'COMPLETED',
  subject: '',
  provider_name: null,
  error_message: null,
  from_number: null,
  call_provider: null,
  cost_amount: null,
  cost_currency: null,
  billed_seconds: null,
  hangup_cause: null,
  ai_engine: null,
  ai_model: null,
  contact_name: 'Rohit',
  contact_value: '9811000001',
  duration_seconds: 0,
  recording_url: 'https://cdn.duncit.com/r.m4a',
  transcript: '',
  transcript_status: 'PENDING',
  transcript_segments: [],
  summary: {
    status: 'PENDING',
    text: '',
    key_points: [],
    follow_ups: [],
    sentiment: null,
    outcome: '',
    reminder_id: null,
    error: '',
  },
  created_at: '2026-11-24T10:00:00.000Z',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockStatus = { playing: false, currentTime: 0, duration: 0 };
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

describe('CallDetails', () => {
  it('plays the recording and says the transcript is on its way', () => {
    renderWithTheme(<CallDetails log={call()} />);
    expect(screen.getByText(/Transcribing/)).toBeOnTheScreen();
    fireEvent.press(screen.getByTestId('comm-play'));
    expect(mockPlayer.play).toHaveBeenCalled();
  });

  it('pauses a playing recording', () => {
    mockStatus = { playing: true, currentTime: 3, duration: 60 };
    renderWithTheme(<CallDetails log={call()} />);
    fireEvent.press(screen.getByTestId('comm-play'));
    expect(mockPlayer.pause).toHaveBeenCalled();
  });

  it('shows where it stands: its own length once known, the call’s until then', () => {
    const { unmount } = renderWithTheme(<CallDetails log={call({ duration_seconds: 134 })} />);
    expect(screen.getByTestId('comm-seek-position')).toHaveTextContent('0:00');
    expect(screen.getByTestId('comm-seek-duration')).toHaveTextContent('2:14');
    unmount();
    mockStatus = { playing: true, currentTime: 65, duration: 130 };
    renderWithTheme(<CallDetails log={call({ duration_seconds: 134 })} />);
    expect(screen.getByTestId('comm-seek-position')).toHaveTextContent('1:05');
    expect(screen.getByTestId('comm-seek-duration')).toHaveTextContent('2:10');
    expect(screen.getByTestId('comm-seek')).toHaveProp('accessibilityValue', {
      min: 0,
      max: 130,
      now: 65,
      text: '1:05 / 2:10',
    });
  });

  it('jumps to where the bar is touched or dragged to, never past its ends', () => {
    mockStatus = { playing: true, currentTime: 10, duration: 100 };
    renderWithTheme(<CallDetails log={call()} />);
    const bar = screen.getByTestId('comm-seek');
    const at = (locationX: number) => ({ nativeEvent: { locationX } });
    fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 200 } } });
    fireEvent(bar, 'responderGrant', at(50));
    fireEvent(bar, 'responderMove', at(120));
    // The time under the thumb is shown while it moves; the recording jumps once it is let go.
    expect(screen.getByTestId('comm-seek-position')).toHaveTextContent('1:00');
    expect(mockPlayer.seekTo).not.toHaveBeenCalled();
    fireEvent(bar, 'responderRelease', at(120));
    expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(60);
    fireEvent(bar, 'responderGrant', at(900));
    fireEvent(bar, 'responderRelease', at(900));
    expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(100);
    // Taken over by a scroll: nothing jumps.
    fireEvent(bar, 'responderGrant', at(20));
    fireEvent(bar, 'responderTerminate');
    fireEvent(bar, 'responderRelease', at(20));
    expect(mockPlayer.seekTo).toHaveBeenCalledTimes(2);
  });

  it('moves ten seconds at a time for a screen reader', () => {
    mockStatus = { playing: false, currentTime: 4, duration: 100 };
    renderWithTheme(<CallDetails log={call()} />);
    const bar = screen.getByTestId('comm-seek');
    const action = (actionName: string) =>
      fireEvent(bar, 'accessibilityAction', { nativeEvent: { actionName } });
    action('increment');
    expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(14);
    action('decrement');
    expect(mockPlayer.seekTo).toHaveBeenLastCalledWith(0);
  });

  it('cannot be moved through before its length is known', () => {
    renderWithTheme(<CallDetails log={call()} />);
    const bar = screen.getByTestId('comm-seek');
    fireEvent(bar, 'layout', { nativeEvent: { layout: { width: 200 } } });
    fireEvent(bar, 'responderGrant', { nativeEvent: { locationX: 50 } });
    fireEvent(bar, 'responderRelease', { nativeEvent: { locationX: 50 } });
    fireEvent(bar, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(mockPlayer.seekTo).not.toHaveBeenCalled();
  });

  it('plays a finished recording from the start', () => {
    mockStatus = { playing: false, currentTime: 60, duration: 60 };
    renderWithTheme(<CallDetails log={call()} />);
    fireEvent.press(screen.getByTestId('comm-play'));
    expect(mockPlayer.seekTo).toHaveBeenCalledWith(0);
    expect(mockPlayer.play).toHaveBeenCalled();
  });

  it('opens the recording, and shares it as a file', async () => {
    renderWithTheme(<CallDetails log={call()} />);
    fireEvent.press(screen.getByTestId('comm-open-recording'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://cdn.duncit.com/r.m4a');
    await act(async () => fireEvent.press(screen.getByTestId('comm-share-recording')));
    expect(FileSystem.downloadAsync).toHaveBeenCalledWith(
      'https://cdn.duncit.com/r.m4a',
      'file:///cache/recording-c1.m4a',
    );
    expect(Sharing.shareAsync).toHaveBeenCalled();
    expect(screen.queryByTestId('comm-share-failed')).toBeNull();
  });

  it('says when the recording could not be shared, until it can be', async () => {
    const download = FileSystem.downloadAsync as jest.Mock;
    renderWithTheme(<CallDetails log={call()} />);
    const share = () =>
      act(async () => fireEvent.press(screen.getByTestId('comm-share-recording')));
    download.mockResolvedValueOnce({ uri: 'file:///cache/x', status: 404 });
    await share();
    expect(screen.getByTestId('comm-share-failed')).toHaveTextContent(/could not be shared/);
    download.mockRejectedValueOnce(new Error('offline'));
    await share();
    expect(screen.getByTestId('comm-share-failed')).toBeOnTheScreen();
    await share();
    expect(screen.queryByTestId('comm-share-failed')).toBeNull();
  });

  it('opens only a web address', () => {
    renderWithTheme(<CallDetails log={call({ recording_url: 'javascript:alert(1)' })} />);
    expect(screen.queryByTestId('comm-open-recording')).toBeNull();
  });

  it('says when the transcript failed, and shows no player without a recording', () => {
    renderWithTheme(<CallDetails log={call({ recording_url: '', transcript_status: 'FAILED' })} />);
    expect(screen.queryByTestId('comm-play')).toBeNull();
    expect(screen.queryByText(/Transcribing/)).toBeNull();
    expect(screen.getByText(/could not be transcribed|Transcript failed/)).toBeOnTheScreen();
  });
});

describe('recordingFileName', () => {
  it('keeps the file’s own extension, or names it as the mp3 Twilio sends', () => {
    expect(recordingFileName('c1', 'https://cdn.duncit.com/a.b/r.wav?sig=x.y')).toBe(
      'recording-c1.wav',
    );
    expect(recordingFileName('c1', 'https://api.twilio.com/2010/Recordings/RE1')).toBe(
      'recording-c1.mp3',
    );
  });
});

describe('CommLogItem', () => {
  it('titles an email by its subject and opens no call details for it', () => {
    renderWithTheme(
      <CommLogItem log={call({ type: 'EMAIL', subject: 'Proposal', status: 'SENT' })} />,
    );
    expect(screen.getByText('Proposal')).toBeOnTheScreen();
    fireEvent.press(screen.getByText('Proposal'));
    expect(screen.queryByTestId('comm-play')).toBeNull();
  });

  it('opens an outgoing call to its recording', () => {
    renderWithTheme(<CommLogItem log={call()} />);
    fireEvent.press(screen.getByText('Outgoing call'));
    expect(screen.getByTestId('comm-play')).toBeOnTheScreen();
  });

  it('draws the open/close arrow in the theme colour, both ways, never the icon default black', () => {
    renderWithTheme(<CommLogItem log={call()} />);
    const icon = (name: string) =>
      screen.UNSAFE_getAllByType(MaterialIcons).find((i) => i.props.name === name);
    const themed = icon('call')?.props.color;
    expect(themed).toEqual(expect.any(String));
    expect(icon('expand-more')?.props.color).toBe(themed);
    fireEvent.press(screen.getByText('Outgoing call'));
    expect(icon('expand-less')?.props.color).toBe(themed);
  });
});
