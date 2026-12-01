import type { CampaignAudiencePerson } from '../../../queries';
import type { AudienceValue } from '../audience';

/** What can be done by hand with one person: taken out, put back, added over a reason, or that taken back. */
export type Move = 'REMOVE' | 'RESTORE' | 'FORCE' | 'UNFORCE';

export type MovablePerson = Pick<CampaignAudiencePerson, 'key' | 'reason' | 'forced' | 'can_force'>;

/** What can be done with this person now; null when nothing can. */
export function moveOf({ key, reason, forced, can_force }: MovablePerson): Move | null {
  if (key === '') return null;
  if (reason === null) return 'REMOVE';
  if (reason === 'REMOVED') return 'RESTORE';
  // Added by hand, and still left out for a reason nobody may add them over.
  if (forced) return 'UNFORCE';
  return can_force ? 'FORCE' : null;
}

/** The audience once these people are moved, each as they can be. */
export function withMoves(value: AudienceValue, people: readonly MovablePerson[]): AudienceValue {
  const removed = new Set(value.removed);
  const forced = new Set(value.forced);
  for (const person of people) {
    const move = moveOf(person);
    if (move === 'REMOVE') removed.add(person.key);
    if (move === 'RESTORE') removed.delete(person.key);
    if (move === 'FORCE') forced.add(person.key);
    if (move === 'REMOVE' || move === 'UNFORCE') forced.delete(person.key);
  }
  return { ...value, removed: [...removed], forced: [...forced] };
}
