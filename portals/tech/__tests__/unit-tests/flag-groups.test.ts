import { describe, expect, it } from 'vitest';
import { groupFlags, groupOptions } from '../../src/pages/feature-flags-page/flag-groups';
import { buildFlagExport, parseFlagImport } from '../../src/pages/feature-flags-page/flag-io';
import { makeFeatureFlagRow } from '../mocks/feature-flag.mock';

const row = (key: string, name: string, over: Parameters<typeof makeFeatureFlagRow>[0] = {}) =>
  makeFeatureFlagRow({ id: key, key, name, description: `${name} description`, ...over });

const support = row('support', 'Support', { enabled: true });
const ticket = row('support_ticket_open', 'Open a Ticket', { parent_key: 'support', enabled: true });
const callback = row('support_callback_request', 'Request a Callback', { parent_key: 'support', enabled: false });
const ai = row('ai', 'AI');
const ask = row('ask_duncit', 'Ask Duncit', { parent_key: 'ai', enabled: true });
const loose = row('maintenance_banner', 'Banner');
const orphan = row('orphan_flag', 'Orphan', { parent_key: 'deleted_group' });
const ALL = [ticket, ask, support, callback, loose, ai, orphan];

describe('groupFlags', () => {
  it('puts every child under its group by name, counts children switched on, and keeps the rest loose', () => {
    const { groups, loose: rest } = groupFlags(ALL);
    expect(groups.map((g) => g.group.key)).toEqual(['ai', 'support']);
    const supportGroup = groups[1];
    expect(supportGroup.children.map((c) => c.key)).toEqual(['support_ticket_open', 'support_callback_request']);
    expect(supportGroup.onCount).toBe(1);
    expect(groups[0].onCount).toBe(1);
    // A child whose group row is gone is shown loose, not lost.
    expect(rest.map((r) => r.key)).toEqual(['maintenance_banner', 'orphan_flag']);
  });

  it('narrows a group to the children that match a search, case-insensitively', () => {
    const { groups, loose: rest } = groupFlags(ALL, '  CALLBACK ');
    expect(groups).toHaveLength(1);
    expect(groups[0].group.key).toBe('support');
    expect(groups[0].children.map((c) => c.key)).toEqual(['support_callback_request']);
    expect(groups[0].onCount).toBe(0);
    expect(rest).toEqual([]);
  });

  it('keeps every child when the group itself matches, and finds loose flags by slug or description', () => {
    expect(groupFlags(ALL, 'support').groups[0].children).toHaveLength(2);
    expect(groupFlags(ALL, 'maintenance_banner').loose.map((r) => r.key)).toEqual(['maintenance_banner']);
    expect(groupFlags(ALL, 'Orphan description').loose.map((r) => r.key)).toEqual(['orphan_flag']);
  });

  it('matches a flag with no description, and returns nothing when nothing matches', () => {
    const bare = row('bare', 'Bare', { description: null as unknown as string });
    expect(groupFlags([bare], 'bare').loose).toEqual([bare]);
    expect(groupFlags(ALL, 'no such feature')).toEqual({ groups: [], loose: [] });
  });
});

describe('groupOptions', () => {
  it('offers every top-level flag but the one being edited, by name', () => {
    expect(groupOptions(ALL, 'ai').map((r) => r.key)).toEqual(['maintenance_banner', 'support']);
    expect(groupOptions(ALL, '').map((r) => r.key)).toEqual(['ai', 'maintenance_banner', 'support']);
  });
});

describe('flag-io groups', () => {
  it('writes each flag’s group into the export', () => {
    const file = buildFlagExport([ticket, support], '2026-12-05T00:00:00.000Z');
    expect(file.flags.map((f) => f.parent_key)).toEqual(['support', null]);
  });

  it('reads a group, a blank or non-string group as none, and leaves it out of a file taken before groups', () => {
    const parsed = parseFlagImport(
      JSON.stringify({
        flags: [
          { key: 'a', name: 'A', parent_key: 'support' },
          { key: 'b', name: 'B', parent_key: '' },
          { key: 'c', name: 'C', parent_key: 7 },
          { key: 'd', name: 'D' },
        ],
      }),
    );
    expect(parsed).toEqual({
      flags: [
        { key: 'a', name: 'A', description: '', enabled: false, parent_key: 'support' },
        { key: 'b', name: 'B', description: '', enabled: false, parent_key: null },
        { key: 'c', name: 'C', description: '', enabled: false, parent_key: null },
        { key: 'd', name: 'D', description: '', enabled: false },
      ],
    });
  });
});
