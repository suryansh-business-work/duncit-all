import type { AppNavItem } from '@duncit/shell';
import type { StudioFlagState } from '@duncit/utils';
import { sharedTail, studioNestedNavItems, type OptionBadges } from './studio-nav';
import {
  activeSection,
  hasPartnerRole,
  optionsPathOf,
  PARTNER_SECTIONS,
  type PartnerRole,
  type PartnerSection,
} from './partner-sections';

/**
 * Per-app configuration for the Duncit Partners console. Reusable configuration
 * only — no dynamic business data. The `key` is the stable portal identifier
 * sent as `portal_key` on login and used by the shared shell.
 */
export type { AppNavItem } from '@duncit/shell';
export type { OptionBadges } from './studio-nav';
export { studioNestedNavItems } from './studio-nav';

export interface AppConfig {
  key: string;
  name: string;
  fullName: string;
  tokenKey: string;
  colorModeKey: string;
  requiredRoles: string[];
  nav: AppNavItem[];
}

export const appConfig: AppConfig = {
  key: 'partners',
  name: 'Partners',
  fullName: 'Duncit Partners',
  tokenKey: 'token',
  colorModeKey: 'partners_color_mode',
  // Partners is a portal-gate-exempt surface: any authenticated user may sign in
  // (e.g. to apply as a host). Access is per area instead — see partner-sections.ts.
  requiredRoles: [],
  // The role-independent tail of the sidebar: MCP, then Help, Gig Jobs and Earn
  // from the shared Studio catalogue. buildNav() puts the open studio's groups above it.
  nav: sharedTail(),
};

/**
 * Where `/` sends somebody: the Options page of the studio they are IN (see
 * useActiveStudio) — the breadcrumb's root crumb and the logo both link to `/`,
 * so "home" must never swap studios. A studio they do not hold, or none
 * remembered yet, falls back to the first partner area they hold.
 *
 * This surface is open to any signed-in user, and somebody with no partner
 * access yet lands on Earn with Duncit — the page that says how to get it, and
 * the one entry their sidebar shows besides the account pages.
 */
export function landingPath(
  roles?: readonly string[] | null,
  productsVisible = true,
  activeRole?: PartnerRole | null,
): string {
  const studio = activeSection(roles, productsVisible, activeRole);
  return studio ? optionsPathOf(studio) : '/earn';
}

export interface BuildNavOptions {
  /** The `is_product_visible` system flag. Off by default, so the Brand
   * Studio — listings, warehouses, ShipRocket — is absent. */
  products?: boolean;
  /** The studio the user is in (see useActiveStudio). Ignored when they do
   * not hold it; the first studio they hold is used instead. */
  activeRole?: PartnerRole | null;
  /** The `auto_pods` feature flag. Off by default, so a studio that lists its
   * options in the sidebar leaves Auto Pods out, as its Options page does. */
  autoPods?: boolean;
  /** Work waiting behind a studio option, by its catalogue key (e.g.
   * `slot-requests`): the entry's red count in the sidebar. */
  badges?: OptionBadges;
  /** The public feature flags: an option whose Studio flag is off leaves the sidebar. */
  flags?: readonly StudioFlagState[];
}

/** Withdrawal for a partner with no studio to show it (see buildNav). */
const WITHDRAWAL_NAV: AppNavItem = { label: 'Withdrawal', labelKey: 'shell.nav.withdrawal', to: '/wallet', icon: 'wallet' };


/**
 * Sidebar nav for the signed-in user: ONE studio at a time — its options under
 * their groups (studioNestedNavItems) — then Help, Gig Jobs and Earn. The studio
 * switcher above it moves between studios.
 *
 * Somebody who holds no studio yet sees the ways in instead (Be a Host, become
 * a Brand partner), so the sidebar still says what this console is for.
 */
export function buildNav(
  roles?: readonly string[] | null,
  options?: Readonly<BuildNavOptions>,
): AppNavItem[] {
  const products = options?.products === true;
  const active = activeSection(roles, products, options?.activeRole);
  const studio = active
    ? studioNestedNavItems(active, options?.autoPods === true, options?.badges, options?.flags)
    : PARTNER_SECTIONS.filter((section) => products || !section.products)
        .map((section) => section.onboarding)
        .filter((item): item is AppNavItem => item !== undefined);
  // Withdrawal is on every studio's Options page. A partner whose only studio
  // is hidden (the shop switched off) holds no studio to show it — but money
  // they already earned must stay withdrawable, so it follows the ROLE here.
  const earns = PARTNER_SECTIONS.some((section) => hasPartnerRole(roles, section.role));
  const withdrawal = !active && earns ? [WITHDRAWAL_NAV] : [];
  return [...studio, ...withdrawal, ...appConfig.nav];
}
