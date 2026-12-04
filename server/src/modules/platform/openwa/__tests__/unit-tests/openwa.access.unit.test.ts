import type { AuthUser, GraphQLContext } from '@context';
import { OPENWA_MANAGE, isSuperAdmin, mayRun, requireLevel, requireManager, rolesFor, viaOf } from '../../openwa.access';
import type { OpenWaSettings } from '../../openwa.settings';

/** Who may do what with the gateway: deny by default, Super Admin always, the settings' seats otherwise. */
const settings = (over: Partial<OpenWaSettings> = {}) =>
  ({ read_roles: ['TECH_MANAGER', 'CRM_MANAGER'], write_roles: ['TECH_MANAGER'], destructive_roles: [], ...over }) as OpenWaSettings;
const person = (roles: string[]): AuthUser => ({ id: 'u1', email: 'a@duncit.com', roles });
const ctx = (user: AuthUser | null, app?: string) => ({ user, client: app ? { app } : undefined }) as unknown as GraphQLContext;
const code = (fn: () => unknown) => {
  try {
    fn();
    return 'NONE';
  } catch (error) {
    return (error as { extensions?: { code?: string } }).extensions?.code;
  }
};

describe('rolesFor', () => {
  it('is Super Admin plus the seats named for that level', () => {
    expect(rolesFor('READ', settings())).toEqual(['SUPER_ADMIN', 'TECH_MANAGER', 'CRM_MANAGER']);
    expect(rolesFor('WRITE', settings())).toEqual(['SUPER_ADMIN', 'TECH_MANAGER']);
    expect(rolesFor('DESTRUCTIVE', settings())).toEqual(['SUPER_ADMIN']);
  });
});

describe('mayRun / requireLevel', () => {
  it('lets a seat named for a level run it, and nobody else', () => {
    expect(mayRun(person(['CRM_MANAGER']), 'READ', settings())).toBe(true);
    expect(mayRun(person(['CRM_MANAGER']), 'WRITE', settings())).toBe(false);
    expect(mayRun(person(['SUPER_ADMIN']), 'DESTRUCTIVE', settings())).toBe(true);
    expect(mayRun(person(['MEMBER']), 'READ', settings())).toBe(false);
  });

  it('answers the person when allowed, and refuses a stranger or someone signed out', () => {
    const tech = person(['TECH_MANAGER']);
    expect(requireLevel(ctx(tech), 'WRITE', settings())).toBe(tech);
    expect(code(() => requireLevel(ctx(null), 'READ', settings()))).toBe('UNAUTHENTICATED');
    expect(code(() => requireLevel(ctx(person(['MEMBER'])), 'READ', settings()))).toBe('FORBIDDEN');
  });

  it('says whether the refusal is about reading or changing', () => {
    expect(() => requireLevel(ctx(person(['MEMBER'])), 'READ', settings())).toThrow(/may not read from the WhatsApp gateway/);
    expect(() => requireLevel(ctx(person(['CRM_MANAGER'])), 'DESTRUCTIVE', settings())).toThrow(/may not change the WhatsApp gateway/);
  });
});

describe('requireManager / isSuperAdmin', () => {
  it('lets only Super Admin and Tech Manager manage the gateway', () => {
    expect(OPENWA_MANAGE).toEqual(['SUPER_ADMIN', 'TECH_MANAGER']);
    expect(requireManager(ctx(person(['TECH_MANAGER']))).id).toBe('u1');
    expect(code(() => requireManager(ctx(person(['CRM_MANAGER']))))).toBe('FORBIDDEN');
    expect(code(() => requireManager(ctx(null)))).toBe('UNAUTHENTICATED');
  });

  it('knows a Super Admin', () => {
    expect(isSuperAdmin(person(['SUPER_ADMIN']))).toBe(true);
    expect(isSuperAdmin(person(['TECH_MANAGER']))).toBe(false);
  });
});

describe('viaOf', () => {
  it('is MCP for an AI client acting for the person, PORTAL otherwise', () => {
    expect(viaOf(ctx(null, 'mcp-tools'))).toBe('MCP');
    expect(viaOf(ctx(null, 'tech'))).toBe('PORTAL');
    expect(viaOf(ctx(null))).toBe('PORTAL');
  });
});
