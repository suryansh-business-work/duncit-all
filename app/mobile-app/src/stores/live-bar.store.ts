import { create } from 'zustand';

interface LiveBarState {
  /** Room Home's live bar takes above the bottom menu; 0 while it is not showing. */
  height: number;
  setHeight: (height: number) => void;
}

/** Everything anchored to the foot of the app stands clear of the live bar by this much. */
export const useLiveBarStore = create<LiveBarState>((set) => ({
  height: 0,
  setHeight: (height) => set({ height }),
}));
