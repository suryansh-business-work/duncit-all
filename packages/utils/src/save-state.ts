/**
 * A card's save state — saving, saved, or the reason it failed — and the one
 * way a write moves it, so the mWeb and native setup cards (Venue Options:
 * Type, Capacity & Hours, Amenities & Security) cannot drift.
 */

export interface SaveState {
  saving: boolean;
  saved: boolean;
  /** What the partner reads when the write failed; null otherwise. */
  error: string | null;
}

/** Nothing written yet. */
export const IDLE_SAVE_STATE: Readonly<SaveState> = { saving: false, saved: false, error: null };

/**
 * Runs one write: clears the last answer, then reports saved or the failure
 * `failMessage` words (the server's own reason, or the card's fallback).
 * Never throws — the failure is the reported state.
 */
export async function trackSave(
  write: () => Promise<void>,
  report: (state: SaveState) => void,
  failMessage: (error: unknown) => string,
): Promise<void> {
  report({ saving: true, saved: false, error: null });
  try {
    await write();
    report({ saving: false, saved: true, error: null });
  } catch (error) {
    report({ saving: false, saved: false, error: failMessage(error) });
  }
}
