import { describe, expect, it } from 'vitest';

import { IDLE_SAVE_STATE, trackSave, type SaveState } from '../src/save-state';

const failMessage = (error: unknown) => `failed: ${String(error)}`;

describe('IDLE_SAVE_STATE', () => {
  it('starts with nothing saving, saved or failed', () => {
    expect(IDLE_SAVE_STATE).toEqual({ saving: false, saved: false, error: null });
  });
});

describe('trackSave', () => {
  it('reports saving while the write runs, then saved', async () => {
    const states: SaveState[] = [];
    let seenWhileWriting: SaveState | undefined;
    await trackSave(
      async () => {
        seenWhileWriting = states.at(-1);
      },
      (state) => states.push(state),
      failMessage,
    );
    expect(seenWhileWriting).toEqual({ saving: true, saved: false, error: null });
    expect(states).toEqual([
      { saving: true, saved: false, error: null },
      { saving: false, saved: true, error: null },
    ]);
  });

  it('reports the failure in the caller words and does not throw', async () => {
    const states: SaveState[] = [];
    await expect(
      trackSave(
        () => Promise.reject(new Error('Venue is closed on that day')),
        (state) => states.push(state),
        failMessage,
      ),
    ).resolves.toBeUndefined();
    expect(states.at(-1)).toEqual({ saving: false, saved: false, error: 'failed: Error: Venue is closed on that day' });
  });
});
