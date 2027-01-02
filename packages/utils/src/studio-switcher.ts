/**
 * The Studio — the ONE page (mWeb) / screen (native) that lists a partner
 * role's options, with the role switcher at its top. Which roles that switcher
 * offers, which role the Studio opens on, and the sidebar's list of studios are
 * one rule, kept here so the two apps cannot disagree (rule 56).
 *
 * Framework-free: every word is a translation KEY.
 */
import { availableModes, type StudioMode, type StudioModeAccess } from './studio-mode';
import type { PartnerStudioMode } from './studio-options';

/** The short name of each role on the Studio's switcher. */
export const STUDIO_ROLE_LABEL_KEY: Readonly<Record<PartnerStudioMode, string>> = {
  HOST: 'mweb.studioOptions.roleHost',
  VENUE: 'mweb.studioOptions.roleVenue',
  ECOMM: 'mweb.studioOptions.roleBrand',
  CLUB: 'mweb.studioOptions.roleClub',
};

/**
 * The partner roles the Studio's switcher offers, in switcher order — only the
 * ones the user holds, and never the E-commerce studio while products are off
 * (`access.products`, the same gate the role switch itself applies).
 */
export function heldStudioModes(
  roles: readonly string[],
  access?: StudioModeAccess,
): PartnerStudioMode[] {
  return availableModes([...roles], access)
    .map((option) => option.mode)
    .filter((mode): mode is PartnerStudioMode => mode !== 'USER');
}

/**
 * The role the Studio opens on: the remembered mode while the user still holds
 * it, otherwise the first role they hold. `null` for a user with no partner
 * role — they have no Studio.
 */
export function studioModeFor(
  mode: StudioMode,
  roles: readonly string[],
  access?: StudioModeAccess,
): PartnerStudioMode | null {
  const held = heldStudioModes(roles, access);
  return held.find((candidate) => candidate === mode) ?? held[0] ?? null;
}

/**
 * The partner studios that stay shut until the account's email is verified:
 * Host, Venue and Club Admin. The Brand studio is not gated.
 */
export const EMAIL_GATED_STUDIO_MODES: readonly PartnerStudioMode[] = ['HOST', 'VENUE', 'CLUB'];

/**
 * Whether opening `mode` must wait for a verified email. Only an explicit
 * `true` counts as verified, so a missing answer never opens a gated studio.
 */
export function studioNeedsVerifiedEmail(
  mode: StudioMode,
  isEmailVerified: boolean | null | undefined,
): boolean {
  if (isEmailVerified === true) return false;
  return EMAIL_GATED_STUDIO_MODES.some((gated) => gated === mode);
}

/** The words of the "verify your email first" message both apps show when a
 * gated studio is opened, as translation keys. */
export const STUDIO_EMAIL_GATE_KEYS = {
  title: 'mweb.studioOptions.emailGateTitle',
  body: 'mweb.studioOptions.emailGateBody',
  action: 'mweb.studioOptions.emailGateAction',
  dismiss: 'mweb.studioOptions.emailGateDismiss',
} as const;

/** The line under each row's name in the sidebar's switcher. */
export const STUDIO_HINT_KEY: Readonly<Record<StudioMode, string>> = {
  USER: 'mweb.studioMode.userHint',
  HOST: 'mweb.studioMode.hostHint',
  VENUE: 'mweb.studioMode.venueHint',
  ECOMM: 'mweb.studioMode.ecommHint',
  CLUB: 'mweb.studioMode.clubHint',
};

/**
 * The sidebar's "Using Duncit as" list: User first, then every studio held, in
 * switcher order. Empty without a partner role — there is nothing to switch.
 */
export function studioSwitcherRows(roles: readonly string[], access?: StudioModeAccess): StudioMode[] {
  const held = heldStudioModes(roles, access);
  return held.length > 0 ? ['USER', ...held] : [];
}
