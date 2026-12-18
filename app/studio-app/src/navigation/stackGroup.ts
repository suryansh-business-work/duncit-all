import type { StudioAccess } from '@studio/access/useStudioAccess';

/** Which set of screens the stack shows. */
export type StackGroup = 'auth' | 'device' | StudioAccess;

/**
 * A paired venue device → its own screens, whoever is signed in (a counter
 * tablet is a counter tablet). Otherwise signed out → the member app's sign-in
 * screens; signed in → the access gate's answer: still checking, couldn't
 * check, no access, or the studio. Swapping the screen set is React
 * Navigation's documented auth pattern, so a change of answer resets the stack
 * instead of leaving a stale screen on top.
 */
export const stackGroup = (
  token: string | null,
  access: StudioAccess,
  paired = false,
): StackGroup => {
  if (paired) return 'device';
  return token ? access : 'auth';
};
