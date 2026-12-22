/**
 * A small popup menu for the control bar (speed, subtitles): a button that
 * says what it opens, and a list of choices of which one is checked. Arrow
 * keys move between the choices, Escape closes and gives focus back.
 */
import { el, icon } from '../survey/dom';
import { PLAYER_BUTTON } from './dom';

export interface MenuOption<V> {
  value: V;
  label: string;
}

export interface PlayerMenu<V> {
  root: HTMLElement;
  button: HTMLButtonElement;
  setOptions: (options: readonly MenuOption<V>[], current: V) => void;
  setCurrent: (current: V) => void;
  close: () => void;
}

const ITEM =
  'flex w-full items-center justify-between gap-4 rounded-xl px-3 py-2 text-left font-head text-sm font-bold text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-primary';

export function createMenu<V extends string | number>(label: string, glyph: string, onPick: (value: V) => void): PlayerMenu<V> {
  const button = el('button', { class: PLAYER_BUTTON, attrs: { type: 'button', 'aria-label': label, title: label, 'aria-haspopup': 'menu', 'aria-expanded': 'false' } }, [
    icon(glyph),
  ]);
  const list = el('ul', { class: 'absolute right-3 bottom-14 z-20 max-h-44 min-w-40 overflow-y-auto rounded-2xl border border-white/20 bg-frame/95 p-1.5 shadow-lift @min-[40rem]:right-0 @min-[40rem]:bottom-12 @min-[40rem]:max-h-none @min-[40rem]:border-0', attrs: { role: 'menu', 'aria-label': label, hidden: true } });
  const root = el('div', { class: '@min-[40rem]:relative' }, [button, list]);
  let options: readonly MenuOption<V>[] = [];
  let current: V | null = null;

  const items = () => [...list.querySelectorAll<HTMLButtonElement>('button')];
  const close = () => {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
  };
  const draw = () => {
    list.replaceChildren(
      ...options.map((option) => {
        const checked = option.value === current;
        const item = el('button', { class: ITEM, attrs: { type: 'button', role: 'menuitemradio', 'aria-checked': String(checked) } }, [
          el('span', { text: option.label }),
          checked ? icon('fa-check') : null,
        ]);
        item.addEventListener('click', () => {
          onPick(option.value);
          close();
          button.focus();
        });
        return el('li', { attrs: { role: 'none' } }, [item]);
      }),
    );
  };

  button.addEventListener('click', () => {
    const opening = list.hidden;
    list.hidden = !opening;
    button.setAttribute('aria-expanded', String(opening));
    if (opening) items().find((item) => item.getAttribute('aria-checked') === 'true')?.focus();
  });
  list.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      button.focus();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    event.stopPropagation();
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    (all[(at + step + all.length) % all.length] as HTMLButtonElement).focus();
  });
  document.addEventListener('click', (event) => {
    if (!root.contains(event.target as Node)) close();
  });

  return {
    root,
    button,
    setOptions: (next, value) => {
      options = next;
      current = value;
      draw();
    },
    setCurrent: (value) => {
      current = value;
      draw();
    },
    close,
  };
}
