import { act, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';
import { AskAvatar } from '../AskAvatar';
import { AskMessageBubble } from '../AskMessageBubble';
import { AskOrb } from '../AskOrb';

const { injectJavaScript } = jest.requireMock('react-native-webview') as {
  injectJavaScript: jest.Mock;
};

// The orb hides itself from screen readers, so it is asked for hidden elements included.
const HIDDEN = { includeHiddenElements: true };
const web = (testID: string) => screen.getByTestId(`${testID}-web`, HIDDEN);

const message = (over: object = {}) => ({
  id: 'm1',
  role: 'assistant' as const,
  content: '',
  status: 'STREAMING',
  attachments: [],
  tool_calls: [],
  actions: [],
  created_at: '2027-01-01T10:00:00.000Z',
  ...over,
});

const bubble = (over: object = {}, speaking = false) => (
  <AskMessageBubble
    message={message(over)}
    canRollback
    voice
    speaking={speaking}
    onDecide={jest.fn()}
    onRollback={jest.fn()}
    onRate={jest.fn()}
    onSpeak={jest.fn()}
  />
);

beforeEach(() => injectJavaScript.mockClear());

describe('the living orb', () => {
  it('draws the shared page in the theme colours, opening in its state', () => {
    renderWithProviders(<AskOrb state="listen" />);
    const { source, style } = web('ask-duncit-orb').props;
    expect(source.html).toContain('<canvas id="o">');
    expect(source.html).toContain('"state":"listen"');
    expect(style.backgroundColor).toBe('transparent');
  });

  it('tells the loaded page each new state without reloading it', () => {
    const { rerender } = renderWithProviders(<AskOrb />);
    const page = web('ask-duncit-orb').props.source;
    injectJavaScript.mockClear();
    rerender(<AskOrb state="think" />);
    expect(injectJavaScript).toHaveBeenLastCalledWith(
      expect.stringContaining('setOrbState("think")'),
    );
    act(() => web('ask-duncit-orb').props.onLoadEnd());
    expect(injectJavaScript).toHaveBeenCalledTimes(2);
    expect(web('ask-duncit-orb').props.source).toBe(page);
  });

  it('keeps a still mark beside an answer at rest', () => {
    renderWithProviders(<AskAvatar />);
    expect(screen.queryByTestId('ask-duncit-avatar-orb', HIDDEN)).toBeNull();
  });

  it.each([
    ['think', {}, false],
    ['write', { content: 'Hello' }, false],
    ['listen', { content: 'Hello', status: 'COMPLETE' }, true],
  ])('is %s beside the answer being worked on', (state, over, speaking) => {
    renderWithProviders(bubble(over, speaking));
    expect(web('ask-duncit-avatar-orb').props.source.html).toContain(`"state":"${state}"`);
  });

  it('is still once the answer is finished', () => {
    renderWithProviders(bubble({ content: 'Hello', status: 'COMPLETE' }));
    expect(screen.queryByTestId('ask-duncit-avatar-orb', HIDDEN)).toBeNull();
  });
});
