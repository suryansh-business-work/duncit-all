import { stackGroup } from '../stackGroup';

describe('stackGroup', () => {
  it('shows the sign-in screens when signed out, whatever the gate said', () => {
    expect(stackGroup(null, 'owner')).toBe('auth');
    expect(stackGroup('', 'no-access')).toBe('auth');
  });

  it('shows a paired venue device its own screens, signed in or not', () => {
    expect(stackGroup(null, 'checking', true)).toBe('device');
    expect(stackGroup('token', 'owner', true)).toBe('device');
  });

  it.each(['checking', 'owner', 'no-access', 'error'] as const)(
    'follows the gate (%s) when signed in',
    (access) => {
      expect(stackGroup('token', access)).toBe(access);
    },
  );
});
