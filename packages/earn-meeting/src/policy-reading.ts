/**
 * The policy drawer's rules, as plain functions: which policies it shows, when
 * the visitor has read far enough to accept, which policy is in view, and what
 * Accept and Deny do to the accepted set. No React, no DOM, so the earnwith
 * island and the onboarding portal read policies by exactly the same rules.
 */

/** One policy at a time (its row was opened), or every signup policy (Accept all). */
export type PolicyReadMode = { kind: 'one'; id: string } | { kind: 'all' };

/** How close to the bottom counts as the end: sub-pixel scroll positions never reach it exactly. */
export const END_TOLERANCE_PX = 8;

/** The ids the drawer shows for a mode, in the order the server listed them. Unknown ids show nothing. */
export function policiesInView<T extends { id: string }>(mode: PolicyReadMode, policies: readonly T[]): T[] {
  if (mode.kind === 'all') return [...policies];
  return policies.filter((policy) => policy.id === mode.id);
}

export interface ScrollBox {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

/** Whether the reader has scrolled to the end. Text shorter than the box is read the moment it shows. */
export function isReadToEnd({ scrollTop, clientHeight, scrollHeight }: ScrollBox, tolerance = END_TOLERANCE_PX): boolean {
  return scrollTop + clientHeight >= scrollHeight - tolerance;
}

export interface SectionTop {
  id: string;
  /** The section's top, measured from the top of the scrolled content. */
  top: number;
}

/**
 * The policy being read: the last section whose top has scrolled past the
 * reading line (`offset` below the box's top). At the very end the last
 * section wins, even when it is too short to reach the line.
 */
export function activeSectionId(sections: readonly SectionTop[], box: ScrollBox, offset = 0): string | null {
  const [first] = sections;
  const last = sections.at(-1);
  if (!first || !last) return null;
  if (isReadToEnd(box)) return last.id;
  const line = box.scrollTop + offset;
  let active = first.id;
  for (const section of sections) {
    if (section.top <= line) active = section.id;
  }
  return active;
}

/** Accept: every id read is added, nothing already accepted is lost, no id twice. */
export function acceptPolicies(accepted: readonly string[], ids: readonly string[]): string[] {
  return [...new Set([...accepted, ...ids])];
}

/** Deny: every id read is taken out of the accepted set. */
export function denyPolicies(accepted: readonly string[], ids: readonly string[]): string[] {
  const denied = new Set(ids);
  return accepted.filter((id) => !denied.has(id));
}
