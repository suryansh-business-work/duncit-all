import { Bag } from './bag';
import type { Disposer, WxItem } from './types';

/** How far down the page has been scrolled, 0 to 100. A page with nothing to scroll is at its end. */
export function scrolledPercent(): number {
  const room = document.documentElement.scrollHeight - globalThis.innerHeight;
  return room <= 0 ? 100 : (globalThis.scrollY / room) * 100;
}

/** A trigger that is set. `fire` pulls it by hand, which is what a preview's buttons do. */
export interface Armed {
  fire: () => void;
  dispose: Disposer;
}

type Arm = (item: WxItem, bag: Bag, fire: () => void) => void;

const ARMS: Readonly<Record<WxItem['trigger'], Arm>> = {
  IMMEDIATE: (_item, _bag, fire) => fire(),
  DELAY: (item, bag, fire) => bag.after(item.delay_seconds * 1000, fire),
  SCROLL: (item, bag, fire) => {
    const check = () => {
      if (scrolledPercent() >= item.scroll_percent) fire();
    };
    bag.on(globalThis, 'scroll', check, { passive: true });
    check();
  },
  EXIT_INTENT: (_item, bag, fire) => {
    bag.on<MouseEvent>(document, 'mouseout', (event) => {
      if (event.relatedTarget === null && event.clientY <= 0) fire();
    });
  },
};

/** Waits for what makes an item appear, then calls back once. */
export function armTrigger(item: WxItem, onFire: () => void): Armed {
  const bag = new Bag();
  const fire = () => {
    if (bag.disposed) return;
    bag.dispose();
    onFire();
  };
  ARMS[item.trigger](item, bag, fire);
  return { fire, dispose: () => bag.dispose() };
}
