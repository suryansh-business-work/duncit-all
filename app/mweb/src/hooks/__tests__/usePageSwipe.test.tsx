import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EDGE_PX, usePageSwipe } from '../usePageSwipe';

function Harness({ onSwipe }: Readonly<{ onSwipe: (way: string) => void }>) {
  usePageSwipe(onSwipe);
  return (
    <>
      <header data-testid="outside">header</header>
      <div id="main-scroll">
        <p data-testid="page">page</p>
        <input data-testid="field" aria-label="field" />
        <div data-testid="row" style={{ overflowX: 'auto' }}>
          <span data-testid="chip">chip</span>
        </div>
        <div data-swipe-row>
          <span data-testid="draft">draft</span>
        </div>
        <div data-testid="wide" style={{ overflowX: 'hidden' }}>
          clipped
        </div>
      </div>
    </>
  );
}

const widen = (element: HTMLElement) => {
  Object.defineProperty(element, 'scrollWidth', { configurable: true, value: 600 });
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: 300 });
};

const drag = (element: Element, from: number, to: number, fingers = 1) => {
  fireEvent.touchStart(element, {
    touches: Array.from({ length: fingers }, () => ({ clientX: from, clientY: 200 })),
  });
  fireEvent.touchEnd(element, { changedTouches: [{ clientX: to, clientY: 204 }] });
};

const mount = () => {
  const onSwipe = vi.fn();
  const view = render(<Harness onSwipe={onSwipe} />);
  return { onSwipe, ...view };
};

describe('usePageSwipe', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reports a swipe over the page, either way', () => {
    const { onSwipe } = mount();
    drag(screen.getByTestId('page'), 300, 150);
    drag(screen.getByTestId('page'), 150, 300);
    expect(onSwipe.mock.calls).toEqual([['left'], ['right']]);
  });

  it('ignores a short drag and a second finger', () => {
    const { onSwipe } = mount();
    drag(screen.getByTestId('page'), 200, 180);
    drag(screen.getByTestId('page'), 300, 100, 2);
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('leaves a swipe-to-delete row its own drags', () => {
    const { onSwipe } = mount();
    drag(screen.getByTestId('draft'), 300, 150);
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('leaves the edges to the phone', () => {
    const { onSwipe } = mount();
    drag(screen.getByTestId('page'), EDGE_PX - 1, 300);
    drag(screen.getByTestId('page'), globalThis.innerWidth - EDGE_PX + 1, 300);
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('leaves the header, a field and a row that scrolls sideways alone', () => {
    const { onSwipe } = mount();
    widen(screen.getByTestId('row'));
    drag(screen.getByTestId('outside'), 300, 100);
    drag(screen.getByTestId('field'), 300, 100);
    drag(screen.getByTestId('chip'), 300, 100);
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('still swipes over content that is only clipped', () => {
    const { onSwipe } = mount();
    widen(screen.getByTestId('wide'));
    drag(screen.getByTestId('wide'), 300, 100);
    expect(onSwipe).toHaveBeenCalledWith('left');
  });

  it('drops a gesture the browser takes over', () => {
    const { onSwipe } = mount();
    const page = screen.getByTestId('page');
    fireEvent.touchStart(page, { touches: [{ clientX: 300, clientY: 200 }] });
    fireEvent.touchCancel(page);
    fireEvent.touchEnd(page, { changedTouches: [{ clientX: 100, clientY: 200 }] });
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('stops listening once the page is gone', () => {
    const remove = vi.spyOn(document, 'removeEventListener');
    const { unmount } = mount();
    unmount();
    expect(remove.mock.calls.map(([type]) => type)).toEqual(
      expect.arrayContaining(['touchstart', 'touchend', 'touchcancel'])
    );
  });
});
