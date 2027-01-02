import { StyleSheet } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';

import { AskDuncitScreen } from '@/screens/AskDuncitScreen';
import { useAskDuncit } from '@/hooks/useAskDuncit';
import { useKeyboardInset } from '@/hooks/useKeyboardInset';
import { renderWithProviders } from '@/utils/test-utils';

const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => ({ setParams: jest.fn(), canGoBack: () => true, goBack: mockGoBack }),
  useRoute: () => ({ params: {} }),
}));
jest.mock('@/hooks/useMe', () => ({ useMe: () => ({ data: { me: { first_name: 'Asha' } } }) }));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn().mockResolvedValue({}) }));
jest.mock('@/hooks/useAskDuncit', () => ({ useAskDuncit: jest.fn() }));
let mockPhase = 'IDLE';
let mockSpeakError: string | null = null;
const mockClearSpeakError = jest.fn();
jest.mock('@/hooks/useAskDuncitVoice', () => ({
  useAskDuncitVoice: () => ({
    speakingId: null,
    dictation: {
      phase: mockPhase,
      levels: [],
      start: jest.fn(),
      stop: jest.fn(),
      cancel: jest.fn(),
    },
    speak: jest.fn(),
    speakError: mockSpeakError,
    clearSpeakError: mockClearSpeakError,
  }),
}));
jest.mock('@/hooks/useKeyboardInset', () => ({ useKeyboardInset: jest.fn(() => 0) }));

const bootstrap = {
  role_key: 'MEMBER',
  available: true,
  unavailable_reason: null,
  alerts: [],
  suggestions: [],
  features: {
    chat_history: false,
    handover: false,
    rollback: false,
    voice: false,
    uploads: false,
    memory: false,
  },
  limits: { max_input_chars: 2000, max_attachments: 0 },
};

function mockAssistant(over: Record<string, unknown> = {}) {
  jest.mocked(useAskDuncit).mockReturnValue({
    bootstrap,
    bootstrapError: null,
    thread: { messages: [], hasMore: false, streamingId: null, conversationId: null },
    loading: false,
    loadError: null,
    sending: false,
    errorText: null,
    handingOver: false,
    send: jest.fn(),
    stop: jest.fn(),
    decide: jest.fn(),
    rollback: jest.fn(),
    rate: jest.fn(),
    loadOlder: jest.fn(),
    handover: jest.fn(),
    clearError: jest.fn(),
    retryBootstrap: jest.fn(),
    ...over,
  } as unknown as ReturnType<typeof useAskDuncit>);
}

/** The bottom padding of the nearest view wrapping the whole conversation (composer included). */
function liftAbove(testID: string): number | undefined {
  let node = screen.getByTestId(testID).parent;
  while (node) {
    const padding = StyleSheet.flatten(node.props.style)?.paddingBottom;
    if (typeof padding === 'number' && padding > 0) return padding;
    node = node.parent;
  }
  return undefined;
}

describe('AskDuncitScreen', () => {
  beforeEach(() => {
    mockPhase = 'IDLE';
    mockSpeakError = null;
    mockClearSpeakError.mockReset();
    mockAssistant();
  });

  it('has the orb hear the person while the microphone listens', () => {
    mockPhase = 'LISTENING';
    renderWithProviders(<AskDuncitScreen />);
    const web = screen.getByTestId('ask-duncit-orb-web', { includeHiddenElements: true });
    expect(web.props.source.html).toContain('"state":"listen"');
  });

  it('shows the assistant as an experimental Beta, with what that means', () => {
    renderWithProviders(<AskDuncitScreen />);
    expect(screen.getByTestId('ask-duncit-beta')).toHaveTextContent('Beta');
    expect(screen.getByTestId('ask-duncit-beta-hint')).toHaveTextContent(/experimental/i);
  });

  it('lifts the composer by the keyboard height so the input is never behind the keyboard', () => {
    jest.mocked(useKeyboardInset).mockReturnValue(312);
    renderWithProviders(<AskDuncitScreen />);
    expect(screen.getByTestId('ask-duncit-input')).toBeTruthy();
    expect(liftAbove('ask-duncit-screen')).toBe(312);
  });

  it('adds no lift while the keyboard is closed', () => {
    jest.mocked(useKeyboardInset).mockReturnValue(0);
    renderWithProviders(<AskDuncitScreen />);
    expect(liftAbove('ask-duncit-screen')).toBeUndefined();
  });

  it('greets the member by name and sends a suggested question', () => {
    const send = jest.fn().mockResolvedValue(undefined);
    const suggestions = [{ id: 'own', label_key: null, label: 'Diwali pods' }];
    mockAssistant({ bootstrap: { ...bootstrap, suggestions }, send });
    renderWithProviders(<AskDuncitScreen />);
    expect(screen.getByText('Good to see you, Asha.')).toBeTruthy();
    fireEvent.press(screen.getByTestId('ask-duncit-suggestion-own'));
    expect(send).toHaveBeenCalledWith('Diwali pods', []);
  });

  it('says so when an answer could not be read aloud, and lets the line be dismissed', () => {
    mockSpeakError = 'askDuncit.errors.INTERNAL';
    const clearError = jest.fn();
    mockAssistant({ clearError });
    renderWithProviders(<AskDuncitScreen />);
    fireEvent.press(screen.getByRole('alert'));
    expect(clearError).toHaveBeenCalled();
    expect(mockClearSpeakError).toHaveBeenCalled();
  });

  it('keeps a way back while loading, and retries a failed start', () => {
    mockAssistant({ bootstrap: null });
    const loading = renderWithProviders(<AskDuncitScreen />);
    fireEvent.press(screen.getByTestId('ask-duncit-back'));
    expect(mockGoBack).toHaveBeenCalled();
    loading.unmount();
    const retryBootstrap = jest.fn().mockResolvedValue(undefined);
    mockAssistant({ bootstrap: null, bootstrapError: new Error('offline'), retryBootstrap });
    renderWithProviders(<AskDuncitScreen />);
    fireEvent.press(screen.getByText('Try again'));
    expect(retryBootstrap).toHaveBeenCalled();
  });
});
