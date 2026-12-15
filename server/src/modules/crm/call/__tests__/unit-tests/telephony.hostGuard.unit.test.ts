/**
 * Which server a Vobiz URL may point at: production refuses staging, local,
 * tunnel and plain http addresses; staging refuses production's address; a
 * local server (where tunnels are tested) accepts anything.
 */
import { hostProblem, productionHostFor, serverEnvOf } from '../../telephony/hostGuard';

const PROD = 'https://server.duncit.com';
const STAGING = 'https://staging.server.duncit.com';

describe('serverEnvOf', () => {
  it('reads production, staging and local from the base URL', () => {
    expect(serverEnvOf(PROD)).toBe('production');
    expect(serverEnvOf(STAGING)).toBe('staging');
    expect(serverEnvOf('https://staging-2.server.duncit.com')).toBe('staging');
    expect(serverEnvOf('http://localhost:2001')).toBe('local');
    expect(serverEnvOf('http://192.168.1.4:2001')).toBe('local');
    expect(serverEnvOf('https://abc.ngrok-free.app')).toBe('local');
    expect(serverEnvOf('not a url')).toBe('local');
  });
});

describe('productionHostFor', () => {
  it('drops the staging label', () => {
    expect(productionHostFor('staging.server.duncit.com')).toBe('server.duncit.com');
  });
});

describe('hostProblem on production', () => {
  it('accepts its own https host', () => {
    expect(hostProblem(`${PROD}/vobiz/inbound/crm_calls/answer`, PROD)).toBeNull();
  });

  it('refuses http, staging, local, tunnel and malformed URLs', () => {
    expect(hostProblem('http://server.duncit.com/x', PROD)).toMatch(/https/);
    expect(hostProblem(`${STAGING}/x`, PROD)).toMatch(/staging address/);
    expect(hostProblem('https://localhost/x', PROD)).toMatch(/local or tunnel/);
    expect(hostProblem('https://10.0.0.4/x', PROD)).toMatch(/local or tunnel/);
    expect(hostProblem('https://x.ngrok.io/x', PROD)).toMatch(/local or tunnel/);
    expect(hostProblem('nope', PROD)).toMatch(/not a valid URL/);
    expect(hostProblem('', PROD)).toMatch(/An empty URL/);
  });
});

describe('hostProblem on staging', () => {
  it('refuses the production host and accepts its own and others', () => {
    expect(hostProblem(`${PROD}/x`, STAGING)).toMatch(/production address/);
    expect(hostProblem(`${STAGING}/x`, STAGING)).toBeNull();
    expect(hostProblem('https://hooks.example.com/x', STAGING)).toBeNull();
  });
});

describe('hostProblem on a local server', () => {
  it('accepts anything', () => {
    expect(hostProblem(`${PROD}/x`, 'http://localhost:2001')).toBeNull();
  });
});
