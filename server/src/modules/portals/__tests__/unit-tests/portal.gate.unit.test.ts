import {
  assertPortalLogin,
  PORTAL_GATE_EXEMPT_KEYS,
  PORTAL_ROLE_REQUIREMENTS,
} from '@modules/portals';
import { loginSchema } from '@modules/access/auth/auth.validator';

describe('assertPortalLogin — server-side portal login gate', () => {
  it('allows login when portal_key is absent or blank', () => {
    expect(() => assertPortalLogin(undefined, ['USER'])).not.toThrow();
    expect(() => assertPortalLogin(null, ['USER'])).not.toThrow();
    expect(() => assertPortalLogin('', ['USER'])).not.toThrow();
    expect(() => assertPortalLogin('   ', ['USER'])).not.toThrow();
  });

  it('never gates the consumer/partner surfaces', () => {
    expect(Array.from(PORTAL_GATE_EXEMPT_KEYS).sort()).toEqual(['mweb', 'native', 'partners']);
    for (const key of PORTAL_GATE_EXEMPT_KEYS) {
      expect(() => assertPortalLogin(key, ['USER'])).not.toThrow();
    }
  });

  it('always allows SUPER_ADMIN into every mapped portal', () => {
    for (const key of Object.keys(PORTAL_ROLE_REQUIREMENTS)) {
      expect(() => assertPortalLogin(key, ['SUPER_ADMIN'])).not.toThrow();
    }
  });

  it('allows a user holding a role granted for the portal', () => {
    expect(() => assertPortalLogin('tech', ['USER', 'TECH_MANAGER'])).not.toThrow();
    expect(() => assertPortalLogin('website-app', ['WEBSITE_MANAGER'])).not.toThrow();
    expect(() => assertPortalLogin('admin', ['CITY_ADMIN'])).not.toThrow();
  });

  it('opens the pet store console to its own staff role, never to a Partner Brand partner', () => {
    expect(PORTAL_ROLE_REQUIREMENTS['ecomm-portal']).toEqual(['ECOMM_STORE_MANAGER']);
    expect(() => assertPortalLogin('ecomm-portal', ['ECOMM_STORE_MANAGER'])).not.toThrow();
    // ECOMM_MANAGER is granted to every approved E-Commerce Brand partner.
    expect(() => assertPortalLogin('ecomm-portal', ['USER', 'ECOMM_MANAGER'])).toThrow(
      'You do not have access to this portal'
    );
  });

  it('opens the Learning console to its own seat and the staff of every console with training videos', () => {
    // [0] is what approving a portal-access request grants.
    expect(PORTAL_ROLE_REQUIREMENTS.learning[0]).toBe('LEARNING_MANAGER');
    for (const role of ['LEARNING_MANAGER', 'CRM_MANAGER', 'FINANCE_USER', 'SUPPORT_USER', 'MARKETING_EDITOR', 'ONBOARDING_MANAGER', 'ALL_VENUES_ACCESS', 'ALL_HOSTS_ACCESS', 'CITY_ADMIN']) {
      expect(() => assertPortalLogin('learning', ['USER', role])).not.toThrow();
    }
    // Members and partners never sign in to staff training.
    expect(() => assertPortalLogin('learning', ['USER', 'VENUE_OWNER', 'HOST'])).toThrow('You do not have access to this portal');
    expect(() => assertPortalLogin('learning', ['ADS_MANAGER'])).toThrow('You do not have access to this portal');
  });

  it('admits the analyst and agent seats to Finance and Support, manager role first', () => {
    // [0] is what approving a portal-access request grants — still the manager.
    expect(PORTAL_ROLE_REQUIREMENTS.finance).toEqual(['FINANCE_MANAGER', 'FINANCE_USER']);
    expect(PORTAL_ROLE_REQUIREMENTS.support).toEqual(['SUPPORT_MANAGER', 'SUPPORT_USER']);
    expect(() => assertPortalLogin('finance', ['FINANCE_USER'])).not.toThrow();
    expect(() => assertPortalLogin('support', ['SUPPORT_USER'])).not.toThrow();
    expect(() => assertPortalLogin('finance', ['SUPPORT_USER'])).toThrow('You do not have access to this portal');
  });

  it('denies a user without any granted role for the portal (FORBIDDEN)', () => {
    expect(() => assertPortalLogin('tech', ['USER'])).toThrow(
      'You do not have access to this portal'
    );
    try {
      assertPortalLogin('finance', ['USER', 'HOST']);
      throw new Error('expected assertPortalLogin to throw');
    } catch (err: any) {
      expect(err.extensions?.code).toBe('FORBIDDEN');
    }
  });

  it('fails CLOSED for an unknown portal key (map not yet updated)', () => {
    expect(() => assertPortalLogin('brand-new-portal', ['USER'])).toThrow(
      'You do not have access to this portal'
    );
    try {
      assertPortalLogin('brand-new-portal', ['TECH_MANAGER']);
      throw new Error('expected assertPortalLogin to throw');
    } catch (err: any) {
      expect(err.extensions?.code).toBe('FORBIDDEN');
    }
  });

  it('still lets SUPER_ADMIN into an unknown portal key', () => {
    expect(() => assertPortalLogin('brand-new-portal', ['SUPER_ADMIN'])).not.toThrow();
  });

  it('covers every portal key the clients ship with a map or exempt entry', () => {
    // Fail-closed only works if the server map stays in step with the portal
    // clients' own appConfig.key values (portals/<name>/src/config/app-config.ts).
    const shippedPortalKeys = [
      'admin', 'ads', 'ai', 'challenge', 'crm', 'developers', 'employee',
      'finance', 'hr', 'legal', 'marketing', 'onboarding', 'partners',
      'products', 'support', 'tech', 'website-app',
    ];
    for (const key of shippedPortalKeys) {
      const known = PORTAL_GATE_EXEMPT_KEYS.has(key) || Boolean(PORTAL_ROLE_REQUIREMENTS[key]);
      expect({ key, known }).toEqual({ key, known: true });
    }
  });
});

describe('loginSchema — optional portal_key', () => {
  it('accepts a login payload without portal_key', async () => {
    const value = await loginSchema.parseAsync({
      email: 'riya@duncit.com',
      password: 'StrongPass123',
    });
    expect(value.portal_key).toBeUndefined();
  });

  it('accepts and keeps a supplied portal_key', async () => {
    const value = await loginSchema.parseAsync({
      email: 'riya@duncit.com',
      password: 'StrongPass123',
      portal_key: 'tech',
    });
    expect(value.portal_key).toBe('tech');
  });
});
