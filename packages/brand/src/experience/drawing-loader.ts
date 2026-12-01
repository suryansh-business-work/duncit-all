import type { Stage } from './stage';

export type Drawing = typeof import('./drawing');

/**
 * Fetches the drawing engine, which only a page with something to draw ever
 * does, and hands it over unless the component has gone meanwhile.
 */
export async function withDrawing(stage: Stage, onLoaded: (drawing: Drawing) => void): Promise<void> {
  try {
    const drawing = await import('./drawing');
    if (!stage.bag.disposed) onLoaded(drawing);
  } catch (error) {
    stage.fail(error);
  }
}

/** Fills each holder with one of the component's small marks. */
export const drawMarks = (stage: Stage, holders: readonly HTMLElement[]): Promise<void> =>
  withDrawing(stage, ({ marks }) => {
    for (const [at, mark] of marks(stage.values, holders.length).entries()) holders[at].append(mark);
  });
