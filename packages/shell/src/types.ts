import type { ReactNode } from 'react';
import type { ApolloClient } from '@apollo/client';
import type { AccentColors, ComponentExtend, PortalColorThemes } from '@duncit/theme';
import type { UserProviderProps } from '@duncit/user-context';
import type { FlatCatalogue } from '@duncit/i18n';

/** A sidebar navigation entry. Items with `children` render as a collapsible group. */
export interface AppNavItem {
  label: string;
  /**
   * Translation key for `label`. When set, the shell renders the catalogue's
   * text instead — see `localizeNav`.
   *
   * `label` stays REQUIRED alongside it rather than becoming a union, because
   * the 26 portals are being localized one at a time: a console that has not
   * been swept yet still renders real words, and the two states cannot both
   * exist in one field without every reader having to handle a missing label.
   */
  labelKey?: string;
  /** Route the item links to. Optional when the item is purely a group header. */
  to?: string;
  icon?: string;
  /** Optional nested children — rendered as a collapsible group. */
  children?: AppNavItem[];
  /** Caption line under the label — rendered only when `featured` is set. */
  caption?: string;
  /** Translation key for `caption`, same arrangement as `labelKey`. */
  captionKey?: string;
  /**
   * Extra words the sidebar's "Search menu…" and the header search also match
   * (payout → Withdrawal). Never shown.
   */
  keywords?: string[];
  /** Translation key for `keywords`: comma-separated words, resolved by `localizeNav`. */
  keywordsKey?: string;
  /** Highlighted "featured" card treatment for a leaf (e.g. Partners' "Earn with Duncit"). */
  featured?: boolean;
  /**
   * Top-level only: the entry leaves the scrolling menu and sits in its own
   * block at the foot of the sidebar, just above the signed-in user — on the
   * full sidebar, the icon rail and the mobile drawer alike. Opt-in; a nav
   * without it renders exactly as before.
   */
  pinBottom?: boolean;
  /**
   * Work waiting on the signed-in user behind this entry (e.g. requests to
   * answer): an animated red count beside the label, its `label` on hover.
   * A group shows the sum of its children's badges while it is closed.
   * Omitted or a count of 0, nothing renders.
   */
  badge?: NavBadge;
  /**
   * What can be done about that waiting work (show it in its list, mark it
   * read…): a three-dot button beside the count opens these. Shown on a leaf
   * only while its badge has a count; the icon rail leaves it out.
   */
  menu?: NavMenuAction[];
}

/** One choice in `AppNavItem.menu`: a page to open, or something to do. */
export interface NavMenuAction {
  /** Stable id, also the React key. */
  key: string;
  label: string;
  /** Translation key for `label`, resolved by `localizeNav`. */
  labelKey?: string;
  /** An `AppIcon` name. */
  icon?: string;
  /** Given, picking it opens this page. */
  to?: string;
  /** Given, picking it runs this (after opening `to`, when both are set). */
  onSelect?: () => void;
}

/** `AppNavItem.badge`: how many things wait, and what to call them on hover. */
export interface NavBadge {
  count: number;
  /** Hover / screen-reader text, e.g. "3 waiting for your action". */
  label?: string;
  /** Translation key for `label`; its `{count}` placeholder gets `count`. */
  labelKey?: string;
}

/** One entry of the header-wide global search. */
export interface SearchItem {
  label: string;
  /** Translation key for `label`, same arrangement as `AppNavItem.labelKey`. */
  labelKey?: string;
  to: string;
  /**
   * Extra terms that match this entry. Deliberately NOT keyed: they are what
   * someone types, not what they read, and a reader searching in their own
   * language is served by the translated `label` matching first.
   */
  keywords?: string[];
  section?: string;
  /** Translation key for `section` — the group heading in the results list. */
  sectionKey?: string;
}

/** A "Coming soon" module card on the portal welcome dashboard. */
export interface AppModule {
  /**
   * Also the card's stable widget id. The dashboard saves each user's layout
   * against that id, so this stays the English literal even once `titleKey` is
   * set — a title that changed with the reader's language would hand every
   * locale a different id and lose the layout they arranged.
   */
  title: string;
  titleKey?: string;
  description: string;
  descriptionKey?: string;
  icon: string;
}

/**
 * Superset of the per-portal `AppConfig` interfaces the 17 `app-config.ts`
 * files re-declared. Extends `PortalBootConfig`, so an `appConfig` typed with
 * this feeds `mountPortal`/`createSession` directly.
 */
export interface AppConfig extends PortalBootConfig {
  fullName: string;
  /**
   * The console's own sentences — the line under the login card and the promo
   * beside it. Each takes an optional key, same arrangement as
   * `AppNavItem.labelKey`: the literal stays required so a console that has not
   * been swept yet still reads correctly.
   */
  tagline: string;
  taglineKey?: string;
  promoTitle: string;
  promoTitleKey?: string;
  promoText: string;
  promoTextKey?: string;
  portalLabel: string;
  loginImage: string;
  requiredRoles: string[];
  nav: AppNavItem[];
  /** Welcome-dashboard "Coming soon" cards (portals with a `WelcomeDashboard`). */
  modules?: AppModule[];
}

/** Portal-specific values the shared Shell needs to boot the provider tree. */
export interface PortalBootConfig {
  /** Stable portal key, e.g. `crm`. Drives the user-cache storage key + PortalModeGate. */
  key: string;
  /** Human portal name, e.g. `CRM` — shown by PortalModeGate. */
  name: string;
  /** localStorage key holding the auth token (decides `isAuthed`). */
  tokenKey: string;
  /** localStorage key for the persisted light/dark color mode. */
  colorModeKey: string;
  /** Brand accent passed to the shared theme; omit to use the Duncit default. */
  accent?: AccentColors;
  /** Colour themes people can pick in the header's Appearance menu (the CRM portal); overrides `accent`. */
  colorThemes?: PortalColorThemes;
  /** Human console title, e.g. `Duncit CRM` — the chrome's header brand link. */
  fullName?: string;
  /** Sidebar navigation tree rendered by the shared chrome. */
  nav?: AppNavItem[];
  /** Header-wide search entries; derived from `nav` when omitted. */
  searchItems?: SearchItem[];
  /** Roles granting access to this console (SUPER_ADMIN always passes). */
  requiredRoles?: string[];
  /** Sidebar footer caption (defaults to `© Duncit`). */
  footerCaption?: string;
}

/** Everything `mountPortal` needs. Only the route tree + a handful of portal
 *  values differ between consoles — the rest of the provider stack is shared. */
export interface MountPortalOptions {
  config: PortalBootConfig;
  /** The portal's configured Apollo client. */
  apolloClient: ApolloClient;
  /** Server GraphQL URL — also used to derive the `/logs` ingest + PortalModeGate. */
  graphqlUrl: string;
  /**
   * Optional Google OAuth client id override. The id normally comes from the
   * server at runtime (the Tech portal's env store); this is only the fallback
   * used when the server has none. Blank on both sides disables Google sign-in.
   */
  googleClientId?: string;
  /** The portal's `logs.portal.<x>` sink. Structured logging is now done at the
   * file level (`logs.portal.<x>.error(...)`), so this is no longer wired into a
   * global console capture — kept for back-compat with the portal main.tsx calls. */
  logsPortal?: import('@duncit/logs').LevelFns;
  /** Fetch the signed-in user (network-only ME query). */
  loadUser: UserProviderProps['loadUser'];
  /** Override the user-cache localStorage key (defaults to `<config.key>_user`). */
  userStorageKey?: string;
  /** The portal's route tree (its `<App />`). */
  children: ReactNode;
  /** Optional per-portal MUI override needing its own dep (e.g. CRM's MuiDataGrid). */
  themeExtend?: ComponentExtend;
  /**
   * Wrap the routed content with extra providers a single portal needs.
   * `ConfirmProvider` and `NotifyHost` are NOT among them — `mountPortal`
   * mounts both for every console, so a portal never repeats them.
   */
  wrap?: (node: ReactNode) => ReactNode;
  /** Extra router-level siblings, rendered beside the shell's own hosts. */
  extras?: ReactNode;
  /**
   * The portal's OWN local fallback copy, layered over the shell's chrome
   * bundle (CLAUDE.md rule 38) — flat `namespace.page.key -> text`, the same
   * shape as the server entries. Without it a portal can only render the keys
   * the shell itself ships.
   */
  i18nFallback?: FlatCatalogue;
  /** Mount element id (default `root`). */
  rootId?: string;
}
