import { create } from 'zustand';

import type { OfferNotice } from '@/hooks/useOfferAnswer';

interface VenueToastState {
  /** Room the waiting cards at the foot of the app take; 0 while none is showing. */
  height: number;
  /** A card says how much room it takes; a host's and a venue's stack, so their rooms add up. */
  setHeight: (height: number, card?: string) => void;
  /** What an answer given from a card came to, shown over the cards for a moment. */
  notice: OfferNotice | null;
  showNotice: (notice: OfferNotice | null) => void;
}

const rooms = new Map<string, number>();

/** Everything anchored to the foot of the app stands clear of the cards by this much. */
export const useVenueToastStore = create<VenueToastState>((set) => ({
  height: 0,
  setHeight: (height, card = 'venue-request-toast') => {
    rooms.set(card, height);
    set({ height: [...rooms.values()].reduce((sum, value) => sum + value, 0) });
  },
  notice: null,
  showNotice: (notice) => set({ notice }),
}));
