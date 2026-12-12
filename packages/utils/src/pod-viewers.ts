/**
 * Who opened a pod — the rule both the portals' "who viewed" dialog and the
 * native Club Admin card name a viewer row by, so neither can call a person
 * something the other does not.
 */
export interface PodViewerIdentity {
  anonymous: boolean;
  name?: string | null;
  username?: string | null;
}

/** The translation keys a viewer row is named from (`podDetailsPanel.podViewers.*`). */
export const POD_VIEWER_LABEL_KEY = {
  anonymous: 'podDetailsPanel.podViewers.anonymous',
  deletedAccount: 'podDetailsPanel.podViewers.deletedAccount',
} as const;

/**
 * Every view made without signing in is one "Anonymous" row; a person is their
 * name, else their @handle; a signed-in row with neither is an account since
 * deleted — never a blank line.
 */
export function podViewerName(row: PodViewerIdentity, t: (key: string) => string): string {
  if (row.anonymous) return t(POD_VIEWER_LABEL_KEY.anonymous);
  if (row.name) return row.name;
  return row.username ? `@${row.username}` : t(POD_VIEWER_LABEL_KEY.deletedAccount);
}
