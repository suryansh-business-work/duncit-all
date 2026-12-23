import { PORTAL_GATE_EXEMPT_KEYS, PORTAL_ROLE_REQUIREMENTS } from '@modules/portals/portal.constants';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { MCP_CATEGORIES } from '../../catalog/categories';
import {
  accessibleEndpoints,
  endpointPath,
  endpointsForCategory,
  findEndpoint,
  findStudioEndpoint,
  MCP_ENDPOINTS,
  opensEndpoint,
  STUDIO_ENDPOINTS,
} from '../../catalog/endpoints';

const keysFor = (roles: string[]) => accessibleEndpoints(roles).map((endpoint) => endpoint.key);

describe('MCP_ENDPOINTS', () => {
  it('has unique, URL-safe keys, none of which is the gateway', () => {
    const keys = MCP_ENDPOINTS.map((endpoint) => endpoint.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toMatch(/^[a-z0-9-]+$/);
      expect(key).not.toBe(GATEWAY_ENDPOINT);
    }
  });

  it('gates every endpoint on a portal the login gate knows (an unknown key would fail closed for everyone)', () => {
    for (const endpoint of MCP_ENDPOINTS) {
      const known = PORTAL_GATE_EXEMPT_KEYS.has(endpoint.portal) || endpoint.portal in PORTAL_ROLE_REQUIREMENTS;
      expect({ endpoint: endpoint.key, known }).toEqual({ endpoint: endpoint.key, known: true });
    }
  });

  it('serves every category on at least one endpoint', () => {
    for (const category of MCP_CATEGORIES) {
      expect({ category: category.key, served: endpointsForCategory(category.key).length > 0 }).toEqual({
        category: category.key,
        served: true,
      });
    }
  });

  it('only names categories that exist', () => {
    const known = new Set<string>(MCP_CATEGORIES.map((category) => category.key));
    for (const endpoint of MCP_ENDPOINTS) for (const category of endpoint.categories) expect(known.has(category)).toBe(true);
  });
});

describe('STUDIO_ENDPOINTS', () => {
  it('is the four partner studios, each a connector of the partners door with one seat', () => {
    expect(STUDIO_ENDPOINTS.map((studio) => [studio.key, studio.label, studio.portal, studio.roles, studio.categories])).toEqual([
      ['venue-studio', 'Venue Studio', 'partners', ['VENUE_OWNER'], ['venues', 'pods']],
      ['host-studio', 'Host Studio', 'partners', ['HOST'], ['hosts', 'pods']],
      ['club-studio', 'Club Admin Studio', 'partners', ['CLUB_ADMIN'], ['clubs', 'pods']],
      ['brand-studio', 'Brand Studio', 'partners', ['ECOMM_MANAGER'], ['partner-brand']],
    ]);
    for (const studio of STUDIO_ENDPOINTS) expect(findEndpoint(studio.key)).toBe(studio);
  });

  it('puts only Venue Studio behind a venue plan, on the venue_smart_mcp flag', () => {
    expect(STUDIO_ENDPOINTS.map((studio) => studio.venuePlanFlag ?? null)).toEqual(['venue_smart_mcp', null, null, null]);
  });

  it('finds a studio by key, and nothing for any other connector', () => {
    expect(findStudioEndpoint('host-studio')?.label).toBe('Host Studio');
    expect(findStudioEndpoint('partners')).toBeUndefined();
    expect(findStudioEndpoint('pods')).toBeUndefined();
  });
});

describe('opensEndpoint', () => {
  it('needs the console door, then one of the endpoint’s own seats; a super admin holds every seat', () => {
    const venue = findStudioEndpoint('venue-studio');
    expect(venue && [opensEndpoint(venue, ['VENUE_OWNER']), opensEndpoint(venue, ['HOST']), opensEndpoint(venue, ['MCP_USER']), opensEndpoint(venue, ['SUPER_ADMIN'])]).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });
});

describe('findEndpoint', () => {
  it('finds an endpoint by key', () => {
    expect(findEndpoint('finance')).toMatchObject({ key: 'finance', label: 'Finance', portal: 'finance', categories: ['finance'] });
  });

  it('has no entry for the gateway or an unknown key', () => {
    expect(findEndpoint(GATEWAY_ENDPOINT)).toBeUndefined();
    expect(findEndpoint('nope')).toBeUndefined();
  });
});

describe('accessibleEndpoints', () => {
  it('opens every endpoint for a super admin', () => {
    expect(keysFor(['SUPER_ADMIN'])).toEqual(MCP_ENDPOINTS.map((endpoint) => endpoint.key));
  });

  it('opens only the member and partner apps, and Duncit Lite, for a plain member', () => {
    expect(keysFor([])).toEqual(['app', 'partners', 'lite']);
  });

  it('adds the finance and loyalty consoles for a finance manager, but not Admin (which wants FINANCE_USER)', () => {
    expect(keysFor(['FINANCE_MANAGER'])).toEqual(['app', 'partners', 'finance', 'loyalty', 'lite']);
  });

  it('opens Admin, Finance and Loyalty for a finance user, as the console logins do', () => {
    expect(keysFor(['FINANCE_USER'])).toEqual(['admin', 'app', 'partners', 'finance', 'loyalty', 'lite']);
  });

  it('opens only the loyalty console for a loyalty manager', () => {
    expect(keysFor(['LOYALTY_MANAGER'])).toEqual(['app', 'partners', 'loyalty', 'lite']);
  });

  it('opens the MCP console for an MCP user', () => {
    expect(keysFor(['MCP_USER'])).toEqual(['app', 'partners', 'mcp', 'lite']);
  });

  it('opens both consoles a role is listed on (onboarding managers reach hosts and venues too)', () => {
    expect(keysFor(['ONBOARDING_MANAGER'])).toEqual(['app', 'partners', 'venues', 'hosts', 'onboarding', 'lite']);
  });

  it('opens the Uploads connector for an uploads manager, and for a tech manager beside Tech', () => {
    expect(keysFor(['UPLOADS_MANAGER'])).toEqual(['app', 'partners', 'uploads', 'lite']);
    expect(keysFor(['TECH_MANAGER'])).toEqual(['app', 'partners', 'tech', 'simulator', 'openwa', 'uploads', 'lite']);
  });

  it('opens the Intel connector for Intel users, without the AI console’s tools', () => {
    expect(keysFor(['INTEL_USER'])).toEqual(['app', 'partners', 'intel', 'lite']);
    expect(findEndpoint('intel')?.categories).toEqual([]);
    expect(keysFor(['AI_MANAGER'])).not.toContain('intel');
  });

  it('opens the Learning connector for a Learning manager, with only the staff-only Learnings operations', () => {
    expect(keysFor(['LEARNING_MANAGER'])).toEqual(['app', 'partners', 'learning', 'lite']);
    expect(findEndpoint('learning')?.categories).toEqual([]);
    // Staff of other consoles sign in to the Learning console, but its connector stays with its own seat.
    expect(PORTAL_ROLE_REQUIREMENTS.learning).toContain('SUPPORT_MANAGER');
    expect(keysFor(['SUPPORT_MANAGER'])).not.toContain('learning');
  });

  it('opens each partner studio for its own seat alone, beside the member and partner apps', () => {
    expect(keysFor(['VENUE_OWNER'])).toEqual(['app', 'partners', 'venue-studio', 'lite']);
    expect(keysFor(['HOST'])).toEqual(['app', 'partners', 'host-studio', 'lite']);
    expect(keysFor(['CLUB_ADMIN'])).toEqual(['app', 'partners', 'club-studio', 'lite']);
    expect(keysFor(['ECOMM_MANAGER'])).toEqual(['app', 'partners', 'brand-studio', 'lite']);
    expect(keysFor(['VENUE_OWNER', 'HOST'])).toEqual(['app', 'partners', 'venue-studio', 'host-studio', 'lite']);
  });

  it('keeps the Uploads connector closed to a console role that is not listed on it', () => {
    expect(keysFor(['MARKETING_MANAGER'])).not.toContain('uploads');
    expect(keysFor(['CITY_ADMIN'])).not.toContain('uploads');
  });
});

describe('endpointsForCategory', () => {
  it('lists every endpoint serving pods', () => {
    expect(endpointsForCategory('pods')).toEqual(['admin', 'app', 'partners', 'venue-studio', 'host-studio', 'club-studio', 'pods', 'regional-club-admin']);
  });

  it('serves partner brands on the Partners app, Brand Studio and the Products console', () => {
    expect(endpointsForCategory('partner-brand')).toEqual(['partners', 'brand-studio', 'products']);
  });

  it('keeps finance on the Finance console only', () => {
    expect(endpointsForCategory('finance')).toEqual(['finance']);
  });

  it('serves logs on Logs, Tech and Tests', () => {
    expect(endpointsForCategory('logs')).toEqual(['logs', 'tech', 'tests']);
  });

  it('serves uploads on the Uploads console and on Admin and Tech, which it moved from', () => {
    expect(endpointsForCategory('uploads')).toEqual(['admin', 'tech', 'uploads']);
    expect(findEndpoint('uploads')).toMatchObject({ key: 'uploads', label: 'Uploads', portal: 'uploads', categories: ['uploads'] });
  });
});

describe('endpointPath', () => {
  it('serves the gateway at /mcp', () => {
    expect(endpointPath(GATEWAY_ENDPOINT)).toBe('/mcp');
  });

  it('serves every other endpoint at /<key>/mcp', () => {
    expect(endpointPath('pods')).toBe('/pods/mcp');
    expect(endpointPath('regional-club-admin')).toBe('/regional-club-admin/mcp');
  });
});
