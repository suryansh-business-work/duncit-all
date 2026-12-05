import type { FeatureFlagRow } from './queries';

/**
 * Arranging the flat flag list into the two levels Tech › Feature Flags shows:
 * a GROUP (a flag other flags sit under) with its children, and the loose
 * flags that belong to no group. Pure, so the page only renders the result.
 */
export interface FlagGroup {
  group: FeatureFlagRow;
  children: FeatureFlagRow[];
  /** Children whose own switch is on. */
  onCount: number;
}

export interface GroupedFlags {
  groups: FlagGroup[];
  loose: FeatureFlagRow[];
}

const byName = (a: FeatureFlagRow, b: FeatureFlagRow) => a.name.localeCompare(b.name);

const matches = (flag: FeatureFlagRow, needle: string) =>
  `${flag.key} ${flag.name} ${flag.description ?? ''}`.toLowerCase().includes(needle);

/**
 * Groups and their children, filtered by `search`. A group stays when it or
 * any child matches; when only children match, only those children show, so
 * searching "callback" opens Support with just Request a Callback in it.
 */
export function groupFlags(rows: readonly FeatureFlagRow[], search = ''): GroupedFlags {
  const needle = search.trim().toLowerCase();
  const keys = new Set(rows.map((row) => row.key));
  // A child whose group row is missing is shown with the loose flags rather
  // than lost (the server reads it as off).
  const inGroup = (row: FeatureFlagRow): row is FeatureFlagRow & { parent_key: string } =>
    !!row.parent_key && keys.has(row.parent_key);
  const childrenOf = new Map<string, FeatureFlagRow[]>();
  for (const row of rows.filter(inGroup)) {
    childrenOf.set(row.parent_key, [...(childrenOf.get(row.parent_key) ?? []), row]);
  }

  const groups: FlagGroup[] = [];
  const loose: FeatureFlagRow[] = [];
  for (const row of [...rows].sort(byName)) {
    if (inGroup(row)) continue;
    const children = (childrenOf.get(row.key) ?? []).sort(byName);
    if (children.length === 0) {
      if (!needle || matches(row, needle)) loose.push(row);
      continue;
    }
    const shown = !needle || matches(row, needle) ? children : children.filter((c) => matches(c, needle));
    if (shown.length === 0) continue;
    groups.push({ group: row, children: shown, onCount: shown.filter((c) => c.enabled).length });
  }
  return { groups, loose };
}

/** The flags a flag may be put under: every group and loose flag but itself. */
export function groupOptions(rows: readonly FeatureFlagRow[], selfKey: string): FeatureFlagRow[] {
  return rows.filter((row) => !row.parent_key && row.key !== selfKey).sort(byName);
}
