import { create } from 'zustand';
import { BAR_SHOWN, barAfterScroll, type BarScrollState } from '@duncit/utils';

interface BottomBarState extends BarScrollState {
  /** A tab's page moved to `y` of the `max` it can scroll. */
  scrolled: (y: number, max: number) => void;
  /** Puts the bar back: another tab opened, whose page is somewhere else. */
  show: () => void;
}

/** Whether the bar at the foot of the app is out of the way of the page being read. */
export const useBottomBarStore = create<BottomBarState>((set) => ({
  ...BAR_SHOWN,
  scrolled: (y, max) => set((state) => barAfterScroll(state, y, max)),
  show: () => set(BAR_SHOWN),
}));
