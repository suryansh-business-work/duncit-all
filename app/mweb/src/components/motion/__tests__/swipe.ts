import { fireEvent, screen } from '@testing-library/react';

/** A finger dragging a swipe-to-delete row open, then pressing the Delete it uncovers. */
export function swipeAndDelete(testId: string) {
  const row = screen.getByTestId(testId);
  const at = (clientX: number) => ({ pointerType: 'touch', pointerId: 1, clientX, clientY: 100 });
  fireEvent.pointerDown(row, at(300));
  fireEvent.pointerMove(row, at(150));
  fireEvent.pointerUp(row, at(150));
  fireEvent.pointerDown(screen.getByTestId(`${testId}-delete`), at(340));
  fireEvent.click(screen.getByTestId(`${testId}-delete`));
}
