import { useEffect, useState } from 'react';
import { usePlanner } from './planner';

/**
 * Lets a day take a post dragged from another one; a day that has passed takes
 * none. The same move is made from the keyboard with Reschedule in the post's
 * menu, so dragging is never the only way.
 */
export function useDropDay(day: string, today: string) {
  const planner = usePlanner();
  const [cell, setCell] = useState<HTMLElement | null>(null);
  const [over, setOver] = useState(false);

  useEffect(() => {
    if (!cell || !planner || day < today) return undefined;

    const dragOver = (event: DragEvent) => {
      if (!planner.drag.current) return;
      // Says the post may be dropped here; without it the browser refuses.
      event.preventDefault();
      setOver(true);
    };
    const dragLeave = () => setOver(false);
    const drop = (event: DragEvent) => {
      event.preventDefault();
      setOver(false);
      const dragged = planner.drag.current;
      if (dragged && dragged.day !== day) planner.moveToDay(dragged.post, dragged.day, day);
    };

    cell.addEventListener('dragover', dragOver);
    cell.addEventListener('dragleave', dragLeave);
    cell.addEventListener('drop', drop);
    return () => {
      cell.removeEventListener('dragover', dragOver);
      cell.removeEventListener('dragleave', dragLeave);
      cell.removeEventListener('drop', drop);
    };
  }, [cell, day, planner, today]);

  return { setCell, over };
}
