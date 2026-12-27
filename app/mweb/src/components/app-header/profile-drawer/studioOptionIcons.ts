import type { StudioOptionIcon } from '@duncit/utils';
import type { ProfileIconKey } from './profileSections';

/**
 * The studio options' semantic icons (@duncit/utils studio-options), drawn
 * with this app's drawer glyphs — the Options pages and the drawer share one
 * icon vocabulary, so a destination wears the same glyph wherever it is listed.
 */
export const STUDIO_OPTION_ICON: Readonly<Record<StudioOptionIcon, ProfileIconKey>> = {
  dashboard: 'dashboard',
  venue: 'venue',
  pods: 'pods',
  create: 'create',
  autopods: 'autopods',
  calendar: 'calendar',
  availability: 'availability',
  settings: 'settings',
  earnings: 'insights',
  publish: 'publish',
  change: 'change',
  requests: 'requests',
  nearby: 'nearby',
  verification: 'verification',
  wallet: 'wallet',
  clubs: 'clubs',
  monitoring: 'monitoring',
  brands: 'ecomm',
  integrations: 'integrations',
  returns: 'returns',
  // The brand desk: its Pod Shop orders wear the shipping truck the buyer's
  // own orders do, its pickup addresses a warehouse.
  orders: 'orders',
  menu: 'menu',
  warehouses: 'warehouses',
  // Money going back to buyers after a deletion — the returns glyph, the nearest the drawer has.
  refunds: 'returns',
  // The host's categories — the badge each approved category is.
  categories: 'badges',
  // A venue's host conversations — the drawer's own chats glyph.
  chat: 'chats',
  // A host's Draft Pods, and the Help / Gig Jobs / Earn rows every studio ends with.
  drafts: 'drafts',
  help: 'support',
  faqs: 'faqs',
  support: 'support',
  policies: 'policies',
  gigs: 'gigs',
  earn: 'earn',
  // Venue Smart, in the drawer's nearest glyphs: the counter takes money, the
  // floor is the menu's tables, devices and cameras watch the venue.
  pos: 'wallet',
  tables: 'menu',
  devices: 'settings',
  cameras: 'monitoring',
  // Reputation: the badge's star, the nearest the drawer has.
  reviews: 'badges',
  // MCP plugs an AI app in — the integrations glyph.
  assistant: 'integrations',
  // Choose features: the switches of the owner's own menu.
  features: 'settings',
};
