/**
 * Support's micro feature flags, each under the `support` group in Tech ›
 * Feature Flags. The apps read them with `useFeatureFlag(key, true)`: the
 * server sends each flag's EFFECTIVE state (its own switch AND the Support
 * group's), so a client never has to look the group up itself.
 *
 * Twin of `SUPPORT_FLAG` in server/src/modules/platform/settings/featureFlagKeys.ts,
 * which cannot import this package; a server unit test keeps the two equal.
 */
export const SUPPORT_FLAGS = {
  TICKET_OPEN: 'support_ticket_open',
  TICKET_REOPEN: 'support_ticket_reopen',
  TICKET_RATING: 'support_ticket_rating',
  CALLBACK_REQUEST: 'support_callback_request',
  SOS: 'support_sos',
  LIVE_CHAT: 'support_live_chat',
  FAQ: 'support_faq',
  TUTORIALS: 'support_tutorials',
  POD_FEEDBACK: 'support_pod_feedback',
} as const;

export type SupportFlagKey = (typeof SUPPORT_FLAGS)[keyof typeof SUPPORT_FLAGS];

/**
 * The flag each Support hub tile needs, by the tile's key (the same keys on
 * mWeb and native). A tile not listed here (All tickets, Grievance, Report a
 * Problem) has no switch of its own and always shows.
 */
export const SUPPORT_SECTION_FLAG: Readonly<Record<string, SupportFlagKey>> = {
  sos: SUPPORT_FLAGS.SOS,
  callback: SUPPORT_FLAGS.CALLBACK_REQUEST,
  tickets: SUPPORT_FLAGS.TICKET_OPEN,
  live: SUPPORT_FLAGS.LIVE_CHAT,
};

/** The Support hub tiles whose feature is on. `isOn` reads one flag. */
export function visibleSupportSections<T extends { key: string }>(
  sections: readonly T[],
  isOn: (flag: SupportFlagKey) => boolean,
): T[] {
  return sections.filter((section) => {
    const flag = SUPPORT_SECTION_FLAG[section.key];
    return flag === undefined || isOn(flag);
  });
}

/**
 * Reads a Support flag from the public flag list. The list is the EFFECTIVE
 * state (flag AND the Support group). While it is still loading, or when a
 * server predates the flag, the feature counts as on: every Support flag is
 * seeded on, so a slow load never hides help from a member.
 */
export function supportFlagReader(
  flags: ReadonlyArray<{ key: string; enabled: boolean }> | undefined,
): (flag: SupportFlagKey) => boolean {
  return (flag) => {
    const found = flags?.find((item) => item.key === flag);
    return found ? found.enabled : true;
  };
}
