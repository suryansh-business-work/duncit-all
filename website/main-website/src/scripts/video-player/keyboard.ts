/**
 * The player's keyboard shortcuts (the shared `playerKeyAction` map: Space/K,
 * J/L and arrows, M, F, C, < >, 0/Home). A key meant for a control that has
 * focus (a button's Space or Enter, a slider's arrows, typing) is left alone.
 */
import { playerKeyAction, type PlayerKeyAction } from '@duncit/utils';

export type PlayerActions = Record<PlayerKeyAction, () => void>;

function ownedByControl(event: KeyboardEvent): boolean {
  const target = event.target as HTMLElement | null;
  const tag = target?.tagName ?? '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return tag === 'BUTTON' && (event.key === ' ' || event.key === 'Enter');
}

export function handlePlayerKey(event: KeyboardEvent, actions: PlayerActions): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || ownedByControl(event)) return false;
  const action = playerKeyAction(event.key);
  if (!action) return false;
  event.preventDefault();
  actions[action]();
  return true;
}
