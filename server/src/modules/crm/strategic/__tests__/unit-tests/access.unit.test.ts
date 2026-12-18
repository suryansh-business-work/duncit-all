import { contextFor, viewer } from '../fixtures.upper';
import { GraphQLError } from 'graphql';
import { assertInCity, isInCity, strategicReader, strategicWriter } from '../../strategic.access';

const codeOf = (act: () => unknown): unknown => {
  try {
    act();
  } catch (error) {
    return (error as GraphQLError).extensions.code;
  }
  return 'allowed';
};

describe('who may use Strategic Onboarding', () => {
  it.each(['SUPER_ADMIN', 'ONBOARDING_MANAGER', 'CRM_MANAGER'])('lets %s read and change everything, everywhere', (role) => {
    expect(strategicReader(contextFor([role]))).toMatchObject({ city: null, canWrite: true, via: 'MANUAL' });
    expect(strategicWriter(contextFor([role]))).toMatchObject({ city: null, canWrite: true });
  });

  it('lets a city admin read their own city and change nothing', () => {
    const ctx = contextFor(['CITY_ADMIN'], { city: 'Pune' });
    expect(strategicReader(ctx)).toMatchObject({ city: 'Pune', canWrite: false });
    expect(codeOf(() => strategicWriter(ctx))).toBe('FORBIDDEN');
  });

  it('shows a city admin with no city assigned nothing at all', () => {
    expect(codeOf(() => strategicReader(contextFor(['CITY_ADMIN'])))).toBe('FORBIDDEN');
  });

  it('turns away other roles and anybody signed out', () => {
    expect(codeOf(() => strategicReader(contextFor(['FINANCE_MANAGER'])))).toBe('FORBIDDEN');
    expect(codeOf(() => strategicReader(contextFor(null)))).toBe('UNAUTHENTICATED');
  });

  it('does not hold an onboarding manager to zones, which no strategic record carries', () => {
    expect(strategicReader(contextFor(['ONBOARDING_MANAGER', 'ZONAL_ADMIN'], { zones: ['East'] })).city).toBeNull();
  });

  it('marks what came through the MCP tools', () => {
    expect(strategicReader(contextFor(['CRM_MANAGER'], { app: 'mcp-tools' })).via).toBe('MCP');
  });
});

describe('the city a viewer is held to', () => {
  const pune = viewer({ city: 'Pune' });

  it('ignores case and spaces, and treats an unknown city as outside', () => {
    expect(isInCity(pune, { city: ' pune ' })).toBe(true);
    expect(isInCity(pune, { city: 'Mumbai' })).toBe(false);
    expect(isInCity(pune, { city: '' })).toBe(false);
    expect(isInCity(viewer(), { city: '' })).toBe(true);
  });

  it('refuses a record outside it', () => {
    expect(() => assertInCity(pune, { city: 'Pune' })).not.toThrow();
    expect(codeOf(() => assertInCity(pune, { city: 'Mumbai' }))).toBe('FORBIDDEN');
    expect(() => assertInCity(pune, { city: 'Mumbai' })).toThrow('Out of city scope');
  });
});
