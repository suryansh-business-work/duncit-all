import { renderHook } from '@testing-library/react-native';

import { useStudioEmailGate } from '@/hooks/useStudioEmailGate';
import { useMe } from '@/hooks/useMe';

jest.mock('@/hooks/useMe', () => ({ useMe: jest.fn() }));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));

const gateFor = (me: Record<string, unknown> | undefined) => {
  (useMe as jest.Mock).mockReturnValue({ data: me ? { me } : undefined });
  return renderHook(() => useStudioEmailGate()).result.current;
};

describe('useStudioEmailGate', () => {
  it('opens the studios of a number-only account on its verified WhatsApp', () => {
    const gate = gateFor({
      email: '',
      is_email_verified: false,
      whatsapp_verified_at: '2026-12-01',
    });
    expect(gate.blocks('HOST')).toBe(false);
    expect(gate.cleared).toBe(true);
  });

  it('still asks an account with an address to verify it', () => {
    const gate = gateFor({
      email: 'riya@duncit.com',
      is_email_verified: false,
      whatsapp_verified_at: '2026-12-01',
    });
    expect(gate.blocks('HOST')).toBe(true);
  });

  it('keeps them shut with nothing proved, and while nothing is loaded', () => {
    expect(gateFor({ email: null, is_email_verified: false }).blocks('VENUE')).toBe(true);
    expect(gateFor(undefined).blocks('CLUB')).toBe(true);
  });

  it('opens them for a verified address', () => {
    const gate = gateFor({ email: 'riya@duncit.com', is_email_verified: true });
    expect(gate.blocks('HOST')).toBe(false);
  });
});
