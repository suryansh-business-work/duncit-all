/** The player's keyboard: what a key means, which keys belong to the focused control, and the help sheet. */
import { describe, expect, it } from 'vitest';
import { LEARNING_SHORTCUT_GROUPS, keyBelongsToPlayer, learningKeyFor, type LearningKey, type LearningKeyAction } from '../src/learning-player/learningKeys';

type Press = Parameters<typeof learningKeyFor>[0];

const press = (key: string, modifiers: Partial<Omit<Press, 'key'>> = {}): Press => ({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...modifiers });

const PLAIN_KEYS: [string, LearningKeyAction][] = [
  [' ', 'toggle'],
  ['k', 'toggle'],
  ['ArrowLeft', 'back5'],
  ['ArrowRight', 'forward5'],
  ['j', 'back10'],
  ['l', 'forward10'],
  ['ArrowUp', 'volumeUp'],
  ['ArrowDown', 'volumeDown'],
  ['m', 'mute'],
  ['f', 'fullscreen'],
  ['t', 'theater'],
  ['i', 'pip'],
  ['c', 'captions'],
  ['e', 'language'],
  ['<', 'slower'],
  ['>', 'faster'],
  ['Home', 'start'],
  ['End', 'end'],
  [',', 'frameBack'],
  ['.', 'frameForward'],
  ['[', 'loopA'],
  [']', 'loopB'],
  ['\\', 'loopClear'],
  ['s', 'snapshot'],
  ['n', 'next'],
  ['p', 'previous'],
  ['v', 'stats'],
  ['?', 'help'],
];

describe('learningKeyFor', () => {
  it.each(PLAIN_KEYS)('reads %j as %s', (key, action) => {
    expect(learningKeyFor(press(key))).toEqual<LearningKey>({ action });
  });

  it('reads letters whatever their case', () => {
    expect(learningKeyFor(press('K'))).toEqual({ action: 'toggle' });
    expect(learningKeyFor(press('F', { shiftKey: true }))).toEqual({ action: 'fullscreen' });
  });

  it('keeps Shift on other keys from changing what they do', () => {
    expect(learningKeyFor(press('?', { shiftKey: true }))).toEqual({ action: 'help' });
    expect(learningKeyFor(press('ArrowLeft', { shiftKey: true }))).toEqual({ action: 'back5' });
  });

  it('turns Shift with the up and down arrows into the 300 % volume keys', () => {
    expect(learningKeyFor(press('ArrowUp', { shiftKey: true }))).toEqual({ action: 'boostUp' });
    expect(learningKeyFor(press('ArrowDown', { shiftKey: true }))).toEqual({ action: 'boostDown' });
    expect(learningKeyFor(press('ArrowUp'))).toEqual({ action: 'volumeUp' });
    expect(learningKeyFor(press('ArrowDown'))).toEqual({ action: 'volumeDown' });
  });

  it.each(['0', '1', '5', '9'])('jumps digit %s to that tenth of the video', (digit) => {
    expect(learningKeyFor(press(digit))).toEqual({ action: 'seekPercent', percent: Number(digit) * 10 });
  });

  it('jumps to every tenth from 0 to 90', () => {
    const percents = Array.from({ length: 10 }, (_, digit) => learningKeyFor(press(String(digit)))?.percent);
    expect(percents).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90]);
  });

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Meta', { metaKey: true }],
    ['Alt', { altKey: true }],
  ])('leaves every key with %s held to the browser', (_name, modifier) => {
    expect(learningKeyFor(press('k', modifier))).toBeNull();
    expect(learningKeyFor(press('ArrowLeft', modifier))).toBeNull();
    expect(learningKeyFor(press('5', modifier))).toBeNull();
    expect(learningKeyFor(press('ArrowUp', { ...modifier, shiftKey: true }))).toBeNull();
  });

  it.each(['a', 'x', 'Enter', 'Escape', 'Tab', 'F5', 'PageUp', 'Shift', '', 'ArrowUpLeft'])('has no meaning for %j', (key) => {
    expect(learningKeyFor(press(key))).toBeNull();
  });
});

describe('keyBelongsToPlayer', () => {
  const element = (tag: string, attributes: Record<string, string> = {}, parent?: HTMLElement): HTMLElement => {
    const node = document.createElement(tag);
    Object.entries(attributes).forEach(([name, value]) => node.setAttribute(name, value));
    parent?.append(node);
    return node;
  };

  it('is true when there is no focused element, or it is not an HTML element', () => {
    expect(keyBelongsToPlayer(null, ' ')).toBe(true);
    expect(keyBelongsToPlayer(document, ' ')).toBe(true);
    expect(keyBelongsToPlayer(new EventTarget(), 'k')).toBe(true);
  });

  it('is true for the player itself and for plain elements inside it', () => {
    expect(keyBelongsToPlayer(element('div', { tabindex: '0' }), ' ')).toBe(true);
    expect(keyBelongsToPlayer(element('video'), 'ArrowLeft')).toBe(true);
    expect(keyBelongsToPlayer(element('div', { role: 'group' }), 'Enter')).toBe(true);
  });

  it.each(['INPUT', 'TEXTAREA', 'SELECT'])('is false in a %s: it needs every key', (tag) => {
    expect(keyBelongsToPlayer(element(tag), 'k')).toBe(false);
    expect(keyBelongsToPlayer(element(tag), 'ArrowLeft')).toBe(false);
  });

  it('is false in editable content', () => {
    const editable = element('div');
    // jsdom does not implement isContentEditable; a browser sets it from contenteditable.
    Object.defineProperty(editable, 'isContentEditable', { value: true });
    expect(keyBelongsToPlayer(editable, 'k')).toBe(false);
  });

  it.each(['slider', 'menuitem', 'menuitemradio', 'menuitemcheckbox', 'option', 'tab', 'radio', 'switch'])('is false on a control with the %s role', (role) => {
    expect(keyBelongsToPlayer(element('div', { role }), 'ArrowLeft')).toBe(false);
    expect(keyBelongsToPlayer(element('div', { role }), ' ')).toBe(false);
  });

  it.each(['dialog', 'menu', 'listbox'])('is false anywhere inside a %s', (role) => {
    const inside = element('button', {}, element('div', {}, element('div', { role })));
    expect(keyBelongsToPlayer(inside, 'ArrowLeft')).toBe(false);
    expect(keyBelongsToPlayer(inside, 'k')).toBe(false);
  });

  it.each([
    ['button', element('button')],
    ['link', element('a', { href: '#x' })],
    ['role=button', element('div', { role: 'button' })],
  ])('leaves Space and Enter to a %s, which is its click', (_name, target) => {
    expect(keyBelongsToPlayer(target, ' ')).toBe(false);
    expect(keyBelongsToPlayer(target, 'Enter')).toBe(false);
  });

  it.each([
    ['button', element('button')],
    ['link', element('a', { href: '#x' })],
    ['role=button', element('div', { role: 'button' })],
  ])('keeps the other keys for the player on a %s', (_name, target) => {
    expect(keyBelongsToPlayer(target, 'ArrowLeft')).toBe(true);
    expect(keyBelongsToPlayer(target, 'k')).toBe(true);
    expect(keyBelongsToPlayer(target, 'f')).toBe(true);
  });

  it('keeps Space and Enter for the player on an element that is not pressable', () => {
    expect(keyBelongsToPlayer(element('div'), ' ')).toBe(true);
    expect(keyBelongsToPlayer(element('div'), 'Enter')).toBe(true);
  });
});

describe('LEARNING_SHORTCUT_GROUPS', () => {
  const items = LEARNING_SHORTCUT_GROUPS.flatMap((group) => group.items);

  it('has unique group ids, and unique line ids across the sheet', () => {
    const groupIds = LEARNING_SHORTCUT_GROUPS.map((group) => group.id);
    expect(new Set(groupIds).size).toBe(groupIds.length);
    const itemIds = items.map((item) => item.id);
    expect(new Set(itemIds).size).toBe(itemIds.length);
  });

  it('has a name and at least one key for every group and line', () => {
    LEARNING_SHORTCUT_GROUPS.forEach((group) => {
      expect(group.id).not.toBe('');
      expect(group.items.length).toBeGreaterThan(0);
    });
    items.forEach((item) => {
      expect(item.id).not.toBe('');
      expect(item.keys.length).toBeGreaterThan(0);
      item.keys.forEach((key) => expect(key.trim()).not.toBe(''));
    });
  });

  it('promises only keys the player really answers', () => {
    const named: Record<string, Press> = {
      Space: press(' '),
      '←': press('ArrowLeft'),
      '→': press('ArrowRight'),
      '↑': press('ArrowUp'),
      '↓': press('ArrowDown'),
      'Shift + ↑': press('ArrowUp', { shiftKey: true }),
      'Shift + ↓': press('ArrowDown', { shiftKey: true }),
      Home: press('Home'),
      End: press('End'),
    };
    const keys = items.flatMap((item) => item.keys).filter((key) => key !== '…');
    expect(keys.length).toBeGreaterThan(0);
    keys.forEach((key) => {
      expect(learningKeyFor(named[key] ?? press(key)), `the sheet lists ${key}`).not.toBeNull();
    });
  });
});
