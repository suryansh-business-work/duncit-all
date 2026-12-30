import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useStudioEmailGate } from '../useStudioEmailGate';

const h = vi.hoisted(() => ({
  me: undefined as undefined | Record<string, unknown>,
  confirm: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('../../user-info/useUserInfo', () => ({ useUserInfo: () => ({ me: h.me }) }));
vi.mock('@duncit/dialogs', () => ({ useConfirm: () => h.confirm }));
vi.mock('react-router', () => ({ useNavigate: () => h.navigate }));

const gate = (me: Record<string, unknown> | undefined) => {
  h.me = me;
  return renderHook(() => useStudioEmailGate()).result.current;
};
const WHEN = '2026-01-01T00:00:00.000Z';

describe('useStudioEmailGate', () => {
  it('lets a number-only account in on its verified WhatsApp number', () => {
    const { blocks, cleared } = gate({ email: null, is_email_verified: false, whatsapp_verified_at: WHEN });
    expect(cleared).toBe(true);
    expect(blocks('HOST')).toBe(false);
  });

  it.each([
    ['an unverified address, even with WhatsApp proved', { email: 'a@x.com', is_email_verified: false, whatsapp_verified_at: WHEN }],
    ['neither an address nor a proved number', { email: null, is_email_verified: false, whatsapp_verified_at: null }],
  ])('keeps the studios shut for %s', (_name, me) => {
    expect(gate(me).blocks('HOST')).toBe(true);
  });

  it('opens for a verified address', () => {
    const open = vi.fn();
    gate({ email: 'a@x.com', is_email_verified: true }).guard('VENUE', open);
    expect(open).toHaveBeenCalledTimes(1);
    expect(h.confirm).not.toHaveBeenCalled();
  });
});
