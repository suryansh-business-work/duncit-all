import type { DragEvent } from 'react';
import { describe, expect, it } from 'vitest';
import { DRAG_MOVE, DRAG_NEW, isSurveyDrag, readDrop, startMoveDrag, startNewDrag } from './dnd';

/** A drag event carrying an in-memory dataTransfer, like the browser's. */
const dragEvent = (data: Record<string, string> = {}, extraTypes: string[] = []) => {
  const store = { ...data };
  const dataTransfer = {
    effectAllowed: 'all',
    get types() {
      return [...Object.keys(store), ...extraTypes];
    },
    setData: (type: string, value: string) => {
      store[type] = value;
    },
    getData: (type: string) => store[type] ?? '',
  };
  return { dataTransfer } as unknown as DragEvent;
};

describe('builder drag and drop', () => {
  it('a palette element carries its question type and reads back as a new question', () => {
    const event = dragEvent();
    startNewDrag(event, 'RATING');
    expect(event.dataTransfer.effectAllowed).toBe('copy');
    expect(isSurveyDrag(event)).toBe(true);
    expect(readDrop(event)).toEqual({ kind: 'new', type: 'RATING' });
  });

  it('a card handle carries its position and reads back as a move', () => {
    const event = dragEvent();
    startMoveDrag(event, 3);
    expect(event.dataTransfer.effectAllowed).toBe('move');
    expect(readDrop(event)).toEqual({ kind: 'move', from: 3 });
  });

  it('a move from the first position is still a move', () => {
    expect(readDrop(dragEvent({ [DRAG_MOVE]: '0' }))).toEqual({ kind: 'move', from: 0 });
  });

  it('ignores a file dragged in from the desktop', () => {
    const event = dragEvent({}, ['Files']);
    expect(isSurveyDrag(event)).toBe(false);
    expect(readDrop(event)).toBeNull();
  });

  it('ignores a type the builder does not know and a position that is not a number', () => {
    expect(readDrop(dragEvent({ [DRAG_NEW]: 'VIDEO' }))).toBeNull();
    expect(readDrop(dragEvent({ [DRAG_MOVE]: 'one' }))).toBeNull();
  });
});
