import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { motion } from '@duncit/auth-tokens';
import { ROW_SWIPE_ACTION_WIDTH } from '@duncit/utils';
import RollingNumber from '../RollingNumber';
import SwipeToDelete from '../SwipeToDelete';
import { avatarFanSx } from '../avatarFan';

const css = () => Array.from(document.querySelectorAll('style'), (node) => node.textContent).join('');

describe('RollingNumber', () => {
  const digits = () => screen.queryByTestId('rolling-digits');
  // jsdom has no AnimationEvent, so React listens for the prefixed name there.
  const finishRoll = () => fireEvent(digits()!, new Event('webkitAnimationEnd', { bubbles: true }));

  it('keeps the real figure in the page once while the drawn digits roll', () => {
    const { container } = render(<RollingNumber value="₹499" />);
    expect(container.textContent).toBe('₹499');
    const columns = Array.from(digits()!.children) as HTMLElement[];
    expect(columns.map((column) => column.dataset.char)).toEqual(['₹', '4', '9', '9']);
    expect(columns[0].dataset.digit).toBeUndefined();
    expect(columns[1].style.getPropertyValue('--roll-from')).toBe('0%');
    expect(columns[1].style.getPropertyValue('--roll-to')).toBe('-40%');
    expect(screen.getByText('₹499')).toHaveStyle({ opacity: '0' });
    expect(digits()).toHaveAttribute('aria-hidden', 'true');
  });

  it('hands over to the real text when done and rolls again from the old figure', () => {
    const { rerender } = render(<RollingNumber value="₹49" />);
    finishRoll();
    expect(digits()).toBeNull();
    expect(screen.getByText('₹49')).toHaveStyle({ opacity: '1' });

    rerender(<RollingNumber value="₹52" />);
    const last = digits()!.lastElementChild as HTMLElement;
    expect(last.style.getPropertyValue('--roll-from')).toBe('-90%');
    expect(last.style.getPropertyValue('--roll-to')).toBe('-20%');
    expect(css()).toContain('prefers-reduced-motion');
  });
});

describe('SwipeToDelete', () => {
  const renderRow = (sx?: Parameters<typeof SwipeToDelete>[0]['sx']) => {
    const onDelete = vi.fn();
    const onOpen = vi.fn();
    render(
      <SwipeToDelete testId="row" onDelete={onDelete} sx={sx}>
        <button type="button" onClick={onOpen}>
          Draft pod
        </button>
      </SwipeToDelete>,
    );
    return { onDelete, onOpen, row: screen.getByTestId('row'), child: screen.getByText('Draft pod') };
  };

  const touch = (x: number, y = 100) => ({ pointerType: 'touch', pointerId: 1, clientX: x, clientY: y });
  const drag = (element: Element, from: number, to: number) => {
    fireEvent.pointerDown(element, touch(from));
    fireEvent.pointerMove(element, touch(to));
    fireEvent.pointerUp(element, touch(to));
  };
  const content = (row: HTMLElement) => row.firstElementChild as HTMLElement;
  const action = () => screen.queryByTestId('row-delete');

  it('uncovers Delete, deletes only on its press, and hides it from readers', () => {
    const { row, child, onDelete, onOpen } = renderRow();
    expect(action()).toBeNull();
    row.setPointerCapture = vi.fn();

    drag(child, 300, 200);
    expect(row.setPointerCapture).toHaveBeenCalledWith(1);
    expect(content(row)).toHaveStyle({ transform: `translateX(${-ROW_SWIPE_ACTION_WIDTH}px)` });
    expect(action()).toHaveAttribute('aria-hidden', 'true');
    expect(action()).toHaveAttribute('tabindex', '-1');
    expect(action()).toHaveTextContent('Delete');
    expect(onDelete).not.toHaveBeenCalled();

    // The click the drag itself ends with presses nothing.
    fireEvent.click(child);
    expect(onOpen).not.toHaveBeenCalled();

    fireEvent.pointerDown(action()!, touch(340));
    fireEvent.pointerUp(action()!, touch(340));
    fireEvent.click(action()!);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(content(row)).toHaveStyle({ transform: 'translateX(0px)' });
  });

  it('closes an open row on a tap before the row is pressed again', () => {
    const { row, child, onOpen } = renderRow([{ mt: 1 }]);
    drag(child, 300, 200);
    fireEvent.click(child);

    fireEvent.pointerDown(child, touch(100));
    fireEvent.pointerUp(child, touch(100));
    fireEvent.click(child);
    expect(onOpen).not.toHaveBeenCalled();
    expect(content(row)).toHaveStyle({ transform: 'translateX(0px)' });

    fireEvent.click(child);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('springs back from a short drag and from a cancelled one', () => {
    const { row, child } = renderRow({ mt: 1 });
    drag(child, 300, 280);
    expect(content(row)).toHaveStyle({ transform: 'translateX(0px)' });

    fireEvent.pointerDown(child, touch(300));
    fireEvent.pointerMove(child, touch(200));
    expect(content(row)).toHaveStyle({ transform: `translateX(${-ROW_SWIPE_ACTION_WIDTH}px)` });
    fireEvent.pointerCancel(child, touch(200));
    expect(content(row)).toHaveStyle({ transform: 'translateX(0px)' });
  });

  it('leaves taps, page scrolls and the mouse alone', () => {
    const { row, child, onOpen } = renderRow();
    fireEvent.pointerDown(child, touch(300));
    fireEvent.pointerMove(child, touch(297, 102));
    fireEvent.pointerUp(child, touch(297, 102));
    fireEvent.click(child);

    fireEvent.pointerDown(child, touch(300, 100));
    fireEvent.pointerMove(child, touch(290, 160));
    fireEvent.pointerMove(child, touch(150, 160));
    fireEvent.pointerUp(child, touch(150, 160));

    fireEvent.pointerDown(child, { pointerType: 'mouse', pointerId: 2, clientX: 300, clientY: 100 });
    fireEvent.pointerMove(child, { pointerType: 'mouse', pointerId: 2, clientX: 150, clientY: 100 });

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(action()).toBeNull();
    expect(content(row)).toHaveStyle({ transform: 'translateX(0px)' });
  });
});

describe('avatarFanSx', () => {
  it('stacks every face on the first one before fanning out', () => {
    const sx = avatarFanSx(3, 28) as Record<string, Record<string, unknown>>;
    expect(sx['& .MuiAvatar-root:nth-of-type(1)']).toEqual({ '--fan-from': '-56px' });
    expect(sx['& .MuiAvatar-root:nth-of-type(3)']).toEqual({ '--fan-from': '0px' });
    expect(String(sx['& .MuiAvatar-root'].animation)).toContain(`${motion.slide}ms`);
  });
});
