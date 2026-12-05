import { describe, expect, it } from 'vitest';
import {
  SUPPORT_FLAGS,
  SUPPORT_SECTION_FLAG,
  supportFlagReader,
  visibleSupportSections,
} from '../src/support-flags';

const SECTIONS = [
  { key: 'sos' },
  { key: 'callback' },
  { key: 'tickets' },
  { key: 'live' },
  { key: 'all' },
  { key: 'grievance' },
  { key: 'feedback' },
];

describe('support flags', () => {
  it('gives every gated tile a Support flag key', () => {
    expect(SUPPORT_SECTION_FLAG).toEqual({
      sos: 'support_sos',
      callback: 'support_callback_request',
      tickets: 'support_ticket_open',
      live: 'support_live_chat',
    });
    for (const key of Object.values(SUPPORT_FLAGS)) expect(key).toMatch(/^support_[a-z_]+$/);
  });

  it('hides exactly the tiles whose feature is off, and keeps tiles with no switch', () => {
    const off = new Set<string>([SUPPORT_FLAGS.SOS, SUPPORT_FLAGS.TICKET_OPEN]);
    const shown = visibleSupportSections(SECTIONS, (flag) => !off.has(flag));
    expect(shown.map((s) => s.key)).toEqual(['callback', 'live', 'all', 'grievance', 'feedback']);
    expect(visibleSupportSections(SECTIONS, () => false).map((s) => s.key)).toEqual(['all', 'grievance', 'feedback']);
  });

  it('reads the effective state from the public list, and counts a flag on while loading or unknown', () => {
    const read = supportFlagReader([
      { key: SUPPORT_FLAGS.SOS, enabled: false },
      { key: SUPPORT_FLAGS.LIVE_CHAT, enabled: true },
    ]);
    expect(read(SUPPORT_FLAGS.SOS)).toBe(false);
    expect(read(SUPPORT_FLAGS.LIVE_CHAT)).toBe(true);
    expect(read(SUPPORT_FLAGS.FAQ)).toBe(true);
    expect(supportFlagReader(undefined)(SUPPORT_FLAGS.SOS)).toBe(true);
  });
});
