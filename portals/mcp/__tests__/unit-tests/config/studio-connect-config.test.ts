import { describe, expect, it } from 'vitest';
import { flattenCatalogue, MCP_BUNDLE } from '@duncit/app-settings';
import { appConfig } from '../../../src/config/app-config';
import { STUDIO_CONNECT_PATH, STUDIO_LOGIN_PATH, studioConnectConfig } from '../../../src/config/studio-connect-config';
import { studioRuntime } from '../../../src/studio-runtime';

describe('the partner consent sign-in', () => {
  it('signs a partner in the way the Partners app does, on a token of its own', () => {
    expect(studioConnectConfig.key).toBe('partners');
    expect(studioConnectConfig.tokenKey).toBe('mcp_studio_token');
    expect(studioConnectConfig.tokenKey).not.toBe(appConfig.tokenKey);
    expect(studioConnectConfig.nav).toEqual([]);
    expect(STUDIO_CONNECT_PATH).toBe('/studio-connect');
    expect(STUDIO_LOGIN_PATH).toBe('/studio-connect/login');
  });

  it('lets in the four studio partners and a super admin, and no console role', () => {
    expect([...studioConnectConfig.requiredRoles].sort()).toEqual(['CLUB_ADMIN', 'ECOMM_MANAGER', 'HOST', 'VENUE_OWNER']);
    const { session } = studioRuntime;
    for (const role of ['VENUE_OWNER', 'HOST', 'CLUB_ADMIN', 'ECOMM_MANAGER', 'SUPER_ADMIN']) expect(session.hasAppAccess([role])).toBe(true);
    expect(session.hasAppAccess(['MCP_USER'])).toBe(false);
    expect(session.hasAppAccess(['USER'])).toBe(false);
  });

  it('keeps its session apart from the console’s', () => {
    localStorage.setItem('mcp_token', 'console-tok');
    expect(studioRuntime.session.getToken()).toBeNull();
    localStorage.setItem('mcp_studio_token', 'partner-tok');
    expect(studioRuntime.session.getToken()).toBe('partner-tok');
    studioRuntime.session.clearToken();
    expect(localStorage.getItem('mcp_studio_token')).toBeNull();
    expect(localStorage.getItem('mcp_token')).toBe('console-tok');
  });

  it('names its sign-in line by a key the mcp bundle ships', () => {
    const shipped = flattenCatalogue(MCP_BUNDLE);
    expect(shipped[studioConnectConfig.taglineKey]).toBe(studioConnectConfig.tagline);
  });
});
