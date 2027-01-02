import type { ClubWaView } from '@duncit/forms/schemas';

/** Given by a surface that shows the panel as a hub with pages (mWeb): the open
 * page, `null` for the hub, and how to open another. Without it the panel is one
 * long page of cards, as the consoles show it. */
export interface ClubWhatsappNav {
  view: ClubWaView | null;
  open: (view: ClubWaView | null) => void;
}
