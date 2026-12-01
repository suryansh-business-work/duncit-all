/**
 * The SonarQube and Unit Test Coverage pages compare a standing value with the
 * one standing when the comparison period ended: the start of the chosen period
 * against the period before, the same date of last year against last year.
 */
jest.mock('@utils/sonarqube', () => ({
  requireSonarConfig: jest.fn(() => Promise.resolve({ projectKey: 'duncit' })),
  sonarPageUrl: (_cfg: unknown, path: string) => `https://sonar.example.test${path}`,
  measureMap: jest.fn(),
  sonarGet: jest.fn(),
}));
jest.mock('../../entity/sonar.data', () => ({
  ...jest.requireActual('../../entity/sonar.data'),
  projectMeasures: jest.fn(),
  measureHistory: jest.fn(),
  failingGateConditions: jest.fn(() => Promise.resolve(0)),
  openIssueFacets: jest.fn(() => Promise.resolve(new Map())),
}));
jest.mock('../../entity/sonar.workspaces', () => ({
  ...jest.requireActual('../../entity/sonar.workspaces'),
  sonarWorkspaces: jest.fn(() => Promise.resolve([])),
}));

import { measureHistory, projectMeasures } from '../../entity/sonar.data';
import { sonarAnalytics } from '../../entity/sonar.analytics';
import { coverageAnalytics } from '../../entity/coverage.analytics';
import { resolvePeriod, type AnalyticsCompare } from '../../entity/window';

const m = (fn: unknown) => fn as jest.Mock;
const NOW = new Date('2026-06-30T12:00:00.000Z');
const at = (iso: string, value: number) => ({ at: new Date(`${iso}T09:00:00.000Z`), value });

const HISTORY = [at('2025-05-20', 90), at('2025-06-20', 70), at('2025-07-10', 60), at('2026-05-15', 20), at('2026-06-15', 12)];

const period = (compare: AnalyticsCompare) => resolvePeriod({ days: 30, compare }, NOW);

beforeEach(() => {
  m(projectMeasures).mockResolvedValue(new Map([['security_hotspots', 9], ['coverage', 88]]));
  m(measureHistory).mockResolvedValue(new Map([['security_hotspots', HISTORY], ['coverage', HISTORY]]));
});

describe.each([
  ['PREVIOUS', 20],
  // 2025-06-30 12:00: the scan of 20 June was standing, the one of 10 July had not run.
  ['YEAR', 70],
] as const)('compared with %s', (compare, standing) => {
  it('reads the value standing when the comparison period ended, on both pages', async () => {
    const sonar = await sonarAnalytics(period(compare));
    expect(sonar.kpis.find((k) => k.key === 'sonar_hotspots')).toMatchObject({ value: 9, previous: standing });

    const coverage = await coverageAnalytics(period(compare));
    expect(coverage.kpis.find((k) => k.key === 'cov_overall')).toMatchObject({ value: 88, previous: standing });
  });
});

it('compares with nothing when no scan is that old', async () => {
  m(measureHistory).mockResolvedValue(new Map([['security_hotspots', [at('2026-06-15', 12)]]]));
  const sonar = await sonarAnalytics(period('PREVIOUS'));
  expect(sonar.kpis.find((k) => k.key === 'sonar_hotspots')).toMatchObject({ value: 9, previous: null });
  // A metric the scan did not measure has no tile, and the gate tile is always there.
  expect(sonar.kpis.map((k) => k.key)).toEqual(['sonar_hotspots', 'sonar_gate_failing']);
});
