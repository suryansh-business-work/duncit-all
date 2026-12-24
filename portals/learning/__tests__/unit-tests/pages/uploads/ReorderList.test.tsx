import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import ReorderList from '../../../../src/pages/uploads/ReorderList';
import { moveOne } from '../../../../src/pages/uploads/useReorderPlaylist';

const video = (id: string, language: 'en' | 'hi' = 'en') => ({ id, title: `Video ${id}`, playlist: 'Basics', language, sort_order: 1 });

/** The list with the order held by a parent, as the dialog holds it. */
function Harness({ initial, onMove }: Readonly<{ initial: ReturnType<typeof video>[]; onMove?: (index: number, delta: -1 | 1) => void }>) {
  const [items, setItems] = useState(initial);
  return (
    <ReorderList
      items={items}
      onMove={(index, delta) => {
        onMove?.(index, delta);
        setItems((current) => moveOne(current, index, delta));
      }}
    />
  );
}

/** The videos in the order they are listed, read from their Down buttons. */
const order = () => screen.getAllByRole('button', { name: /down$/ }).map((button) => button.getAttribute('aria-label'));

describe('the playlist order list', () => {
  it('numbers the videos, names each one\'s language and gives each an Up and a Down button', () => {
    render(<Harness initial={[video('a'), video('b', 'hi')]} />);
    expect(screen.getByRole('img', { name: 'Position 1' })).toHaveTextContent('1');
    expect(screen.getByRole('img', { name: 'Position 2' })).toHaveTextContent('2');
    expect(screen.getByText('English')).toBeInTheDocument();
    expect(screen.getByText('Hindi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move Video a up' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move Video b down' })).toBeInTheDocument();
  });

  it('cannot move the first video up or the last one down', () => {
    render(<Harness initial={[video('a'), video('b')]} />);
    expect(screen.getByRole('button', { name: 'Move Video a up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Video b down' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Video a down' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Move Video b up' })).toBeEnabled();
  });

  it('moves a video down, tells the parent which and says where it went', () => {
    const onMove = vi.fn();
    render(<Harness initial={[video('a'), video('b'), video('c')]} onMove={onMove} />);
    fireEvent.click(screen.getByRole('button', { name: 'Move Video a down' }));
    expect(onMove).toHaveBeenCalledWith(0, 1);
    expect(order()).toEqual(['Move Video b down', 'Move Video a down', 'Move Video c down']);
    expect(screen.getByRole('status')).toHaveTextContent('Video a is now number 2');
  });

  it('keeps the keyboard focus on the button that was pressed', () => {
    render(<Harness initial={[video('a'), video('b'), video('c')]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Move Video a down' }));
    expect(screen.getByRole('button', { name: 'Move Video a down' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Move Video c up' }));
    expect(order()).toEqual(['Move Video b down', 'Move Video c down', 'Move Video a down']);
    expect(screen.getByRole('button', { name: 'Move Video c up' })).toHaveFocus();
  });

  it('puts the focus on the opposite button when the video lands at an end', () => {
    render(<Harness initial={[video('a'), video('b')]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Move Video a down' }));
    // Video a is now last, so its Down button is disabled: Up takes the focus.
    expect(screen.getByRole('button', { name: 'Move Video a down' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Video a up' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Move Video a up' }));
    expect(screen.getByRole('button', { name: 'Move Video a up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move Video a down' })).toHaveFocus();
  });
});
