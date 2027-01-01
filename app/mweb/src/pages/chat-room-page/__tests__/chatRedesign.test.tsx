import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { MockedProvider } from '@apollo/client/testing/react';
import { describe, expect, it, vi } from 'vitest';
import BubbleContent from '../BubbleContent';
import ChatMessageList from '../ChatRoomPage/ChatMessageList';
import MessageBubble from '../MessageBubble';
import ReactionRow from '../ReactionRow';

const message = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  user_id: 'u-other',
  user_name: 'Ravi',
  user_photo: null,
  type: 'TEXT',
  text: `text ${id}`,
  image_url: null,
  deleted: false,
  createdAt: '2026-12-01T06:00:00.000Z',
  edited_at: null,
  reactions: [],
  ...over,
});

const scrollRef = createRef<HTMLDivElement>();
const list = (messages: ReturnType<typeof message>[]) => (
  <ChatMessageList
    scrollRef={scrollRef}
    podEnded={null}
    messages={messages}
    myId="me"
    canLoadOlder={false}
    loadOlder={vi.fn().mockResolvedValue(undefined)}
    onOpenProfile={vi.fn()}
  />
);

// The list reads the admin's date settings; no answer is needed for these.
const renderList = (ui: ReturnType<typeof list>) => render(ui, { wrapper: MockedProvider });

const styleOf = (id: string) => getComputedStyle(screen.getByTestId(`chat-line-${id}`));

describe('a run of messages', () => {
  it('names the sender once and stands the next run apart', () => {
    renderList(list([message('a'), message('b'), message('c', { user_id: 'me', user_name: 'Me' })]));
    expect(screen.getAllByText('Ravi')).toHaveLength(1);
    expect(screen.getByText('R')).toBeInTheDocument();
    expect(styleOf('a').paddingTop).toBe('9px');
    expect(styleOf('b').paddingTop).toBe('3px');
    expect(styleOf('c').paddingTop).toBe('9px');
  });

  it('shows the photo where there is one, and a question mark for a sender with no name', () => {
    const { container, rerender } = render(
      <MessageBubble message={message('a', { user_photo: 'https://cdn/a.png' })} mine={false} />,
    );
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn/a.png');
    rerender(<MessageBubble message={message('a', { user_name: '' })} mine={false} />);
    expect(screen.getByText('?')).toBeInTheDocument();
  });

  it('opens an empty room, then animates only what is sent after', () => {
    const { rerender } = renderList(list([message('a')]));
    expect(styleOf('a').animation).toBe('');
    rerender(list([message('a'), message('b', { createdAt: '2026-12-01T06:05:00.000Z' })]));
    expect(styleOf('a').animation).toBe('');
    expect(styleOf('b').animation).toContain('duncit-chat-rise');
  });

  it('counts every line as new in a room that opened empty', () => {
    const { rerender } = renderList(list([]));
    rerender(list([message('a')]));
    expect(styleOf('a').animation).toContain('duncit-chat-rise');
  });
});

describe('ReactionRow', () => {
  const row = (emojis: string[]) => (
    <ReactionRow messageId="m" reactions={emojis.map((emoji, i) => ({ user_id: `u${i}`, emoji }))} />
  );

  it('counts each emoji once, and pops in only the ones added on screen', () => {
    const { rerender, container } = render(row([]));
    expect(container).toBeEmptyDOMElement();
    rerender(row(['👍', '👍']));
    expect(screen.getByTestId('reaction-m-👍')).toHaveTextContent('👍 2');
    expect(screen.getByTestId('reaction-m-👍')).toHaveAttribute('data-fresh', 'true');
  });

  it('keeps the ones it opened with still', () => {
    render(row(['❤️']));
    expect(screen.getByTestId('reaction-m-❤️')).not.toHaveAttribute('data-fresh');
  });
});

describe('what a bubble carries', () => {
  const photo = message('p', { type: 'IMAGE', image_url: 'https://cdn/p.png' });

  it('opens a photo on a tap, without the double tap reaching the bubble', () => {
    const onOpenImage = vi.fn();
    const outer = vi.fn();
    render(
      <div onDoubleClick={outer}>
        <BubbleContent message={photo} mine={false} onOpenImage={onOpenImage} />
      </div>,
    );
    const button = screen.getByTestId('chat-message-image-p');
    fireEvent.click(button);
    fireEvent.doubleClick(button);
    expect(onOpenImage).toHaveBeenCalledWith('p');
    expect(outer).not.toHaveBeenCalled();
  });

  it('draws no source for a photo that has no address', () => {
    render(<BubbleContent message={message('n', { type: 'IMAGE' })} mine={false} />);
    expect(screen.getByRole('img')).not.toHaveAttribute('src');
  });

  it('opens the profile a mention names', () => {
    const onOpenProfile = vi.fn();
    const text = message('t', { text: 'hi @Asha', mention_users: [{ user_id: 'a1', full_name: 'Asha' }] });
    render(<BubbleContent message={text} mine={false} onOpenProfile={onOpenProfile} />);
    fireEvent.click(screen.getByTestId('chat-mention-a1'));
    expect(onOpenProfile).toHaveBeenCalledWith('a1');
  });

  it('opens the photo viewer and jumps to an answered line from the list', () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const reply = message('r', { reply_to: { id: 'p', user_name: 'Ravi', text: 'look', type: 'TEXT' } });
    renderList(list([photo, reply]));
    fireEvent.click(screen.getByTestId('chat-quote-p'));
    expect(scrollIntoView).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('chat-message-image-p'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
