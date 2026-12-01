import type { ExperienceSettings } from './api';
import type { Bag } from './bag';
import type { Disposer, WxDevice, WxItem, WxValues } from './types';

/** What a component is given to draw itself with, and how it talks back. */
export interface Stage {
  item: WxItem;
  /** What it says to this visitor: the item's values, or its variant's. */
  values: WxValues;
  variant: string | null;
  settings: ExperienceSettings;
  /** The page it is on. */
  path: string;
  /** Drawn for staff looking at a draft: nothing is sent or remembered. */
  preview: boolean;
  /** Undone when the component goes away, whatever the reason. */
  bag: Bag;
  /** The server's time, in milliseconds. */
  now: () => number;
  device: () => WxDevice;
  /** An element id no other component has. */
  id: (name: string) => string;
  /** The visitor pressed one of its buttons. */
  press: (href: string) => void;
  /** The visitor used it some other way. */
  interact: () => void;
  /** The visitor closed it. */
  close: () => void;
  /** Its countdown ran out and it is to go. */
  end: () => void;
  /** The visitor did what the campaign is for. */
  convert: () => void;
  /** Something it loaded afterwards failed: it is taken off the page. */
  fail: (error: unknown) => void;
  /** Countdowns that can be run out by hand, for a preview. */
  endings: Set<Disposer>;
}

/** Draws a component and returns its element; null for one that has none of its own (a colour, a logo). */
export type Draw = (stage: Stage) => HTMLElement | null;

/** The slot of a place, where the site's own markup has one. */
export const slotOf = (placement: string): HTMLElement | null => document.querySelector(`[data-wx-slot="${placement}"]`);

/** The part of the site a decoration hangs on (`data-wx-anchor`). */
export const anchorOf = (name: string): HTMLElement | null => document.querySelector(`[data-wx-anchor="${name}"]`);
