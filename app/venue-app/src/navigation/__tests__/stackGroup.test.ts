import { stackGroup } from '../stackGroup';

describe('stackGroup', () => {
  it('shows the sign-in screens when signed out, whatever the gate said', () => {
    expect(stackGroup(null, 'owner')).toBe('auth');
    expect(stackGroup('', 'no-venue')).toBe('auth');
  });

  it.each(['checking', 'owner', 'no-venue', 'error'] as const)(
    'follows the gate (%s) when signed in',
    (access) => {
      expect(stackGroup('token', access)).toBe(access);
    },
  );
});
