/** The player's keyboard: which key does what, which keys the player leaves to the control that has focus, and the help sheet's list. */

export type LearningKeyAction =
  | 'toggle'
  | 'back5'
  | 'forward5'
  | 'back10'
  | 'forward10'
  | 'volumeUp'
  | 'volumeDown'
  | 'boostUp'
  | 'boostDown'
  | 'mute'
  | 'fullscreen'
  | 'theater'
  | 'pip'
  | 'captions'
  | 'language'
  | 'slower'
  | 'faster'
  | 'start'
  | 'end'
  | 'seekPercent'
  | 'frameBack'
  | 'frameForward'
  | 'loopA'
  | 'loopB'
  | 'loopClear'
  | 'snapshot'
  | 'next'
  | 'previous'
  | 'stats'
  | 'help';

export interface LearningKey {
  action: LearningKeyAction;
  /** The share of the video a digit key jumps to (0..90). */
  percent?: number;
}

const PLAIN: Readonly<Record<string, LearningKeyAction>> = {
  ' ': 'toggle',
  k: 'toggle',
  ArrowLeft: 'back5',
  ArrowRight: 'forward5',
  j: 'back10',
  l: 'forward10',
  ArrowUp: 'volumeUp',
  ArrowDown: 'volumeDown',
  m: 'mute',
  f: 'fullscreen',
  t: 'theater',
  i: 'pip',
  c: 'captions',
  b: 'language',
  e: 'language',
  '<': 'slower',
  '>': 'faster',
  Home: 'start',
  End: 'end',
  ',': 'frameBack',
  '.': 'frameForward',
  '[': 'loopA',
  ']': 'loopB',
  '\\': 'loopClear',
  s: 'snapshot',
  n: 'next',
  p: 'previous',
  v: 'stats',
  '?': 'help',
};

/** What a key press means to the player, or null. Shift with the up / down arrows reaches 300 %. */
export function learningKeyFor(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>): LearningKey | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (/^[0-9]$/.test(key)) return { action: 'seekPercent', percent: Number(key) * 10 };
  const action = PLAIN[key];
  if (!action) return null;
  if (event.shiftKey && (action === 'volumeUp' || action === 'volumeDown')) return { action: action === 'volumeUp' ? 'boostUp' : 'boostDown' };
  return { action };
}

/** Controls that use these keys themselves: the player stays out of their way. */
const OWN_KEYS_ROLES = new Set(['slider', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'tab', 'radio', 'switch']);

/**
 * False when the focused element needs the key for itself: a text box, a slider,
 * a menu or dialog, and Space / Enter on a button or link (that is its click).
 */
export function keyBelongsToPlayer(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof HTMLElement)) return true;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return false;
  if (OWN_KEYS_ROLES.has(target.getAttribute('role') ?? '')) return false;
  if (target.closest('[role="dialog"],[role="menu"],[role="listbox"]')) return false;
  const pressable = ['BUTTON', 'A'].includes(target.tagName) || target.getAttribute('role') === 'button';
  return !(pressable && (key === ' ' || key === 'Enter'));
}

/** Outside the player these keys move the page, so they stay the page's. */
const PAGE_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Home', 'End']);

/** True when a key pressed outside the player is not the player's: it scrolls the page, or something open over the page has it. */
export function keyBelongsToPage(target: EventTarget | null, key: string): boolean {
  return PAGE_KEYS.has(key) || (target instanceof HTMLElement && target.closest('.MuiModal-root,.MuiPopover-root') !== null);
}

/** One line of the shortcuts sheet: its words are `learning.player.shortcut.<id>`. */
export interface LearningShortcut {
  id: string;
  keys: readonly string[];
}

export const LEARNING_SHORTCUT_GROUPS: readonly { id: string; items: readonly LearningShortcut[] }[] = [
  {
    id: 'playback',
    items: [
      { id: 'language', keys: ['B', 'E'] },
      { id: 'toggle', keys: ['Space', 'K'] },
      { id: 'speed', keys: ['<', '>'] },
      { id: 'frame', keys: [',', '.'] },
      { id: 'loop', keys: ['[', ']', '\\'] },
      { id: 'next', keys: ['N', 'P'] },
    ],
  },
  {
    id: 'seeking',
    items: [
      { id: 'seek5', keys: ['←', '→'] },
      { id: 'seek10', keys: ['J', 'L'] },
      { id: 'percent', keys: ['0', '…', '9'] },
      { id: 'edges', keys: ['Home', 'End'] },
    ],
  },
  {
    id: 'sound',
    items: [
      { id: 'volume', keys: ['↑', '↓'] },
      { id: 'boost', keys: ['Shift + ↑', 'Shift + ↓'] },
      { id: 'mute', keys: ['M'] },
    ],
  },
  {
    id: 'view',
    items: [
      { id: 'fullscreen', keys: ['F'] },
      { id: 'theater', keys: ['T'] },
      { id: 'pip', keys: ['I'] },
      { id: 'captions', keys: ['C'] },
      { id: 'snapshot', keys: ['S'] },
      { id: 'stats', keys: ['V'] },
      { id: 'help', keys: ['?'] },
    ],
  },
];
