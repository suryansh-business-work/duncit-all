import { TelemetryLogModel } from '@modules/platform/telemetry/telemetry.model';
import { GraphqlOperationModel, GraphqlOperationStatModel } from '@modules/platform/graphqlMonitor/graphqlMonitor.model';
import { RuntimeDeploymentModel } from '../../runtimeDeployment.model';
import { clampHours, runtimeHealthService } from '../../runtimeHealth.service';

const HOUR = 3_600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);
const FAR = new Date(Date.now() + 30 * 24 * HOUR);

function log(over: Record<string, unknown>) {
  return {
    app: 'mWeb',
    platform: 'web',
    environment: 'localhost',
    source: 'mWeb',
    level: 'error',
    page: '/pods/:id',
    component: 'PodCard',
    created_at: ago(1),
    ...over,
  };
}

async function seedLogs() {
  await TelemetryLogModel.insertMany([
    // mWeb: a boundary that caught (a crash) on an older build, then a newer one.
    log({ component: 'errorBoundary', data: { event: 'CAUGHT' }, client: { app_version: '1.86.0' }, created_at: ago(3), error: { name: 'TypeError', message: 'old crash' } }),
    log({ component: 'errorBoundary', data: { event: 'CAUGHT' }, client: { app_version: '1.87.0' }, created_at: ago(2), error: { name: 'TypeError', message: 'x is undefined' } }),
    // The person pressed Report an Issue: an error, not a crash.
    log({ component: 'errorBoundary', data: { event: 'REPORTED' }, created_at: ago(1.5) }),
    log({ level: 'warn', page: '/home', created_at: ago(1) }),
    // The native app: a fatal global error (a crash) and a non-fatal one.
    log({ app: 'mobileApp', platform: 'native', source: 'mobileApp:ios', page: '/wallet', component: 'globalError', data: { fatal: true }, error: { name: 'Error', message: 'native crash' } }),
    log({ app: 'mobileApp', platform: 'native', source: 'mobileApp:ios', page: '/wallet', component: 'globalError', data: { fatal: false } }),
    // Outside what counts: another environment, outside the window, below warn.
    log({ environment: 'production', error: { name: 'E', message: 'prod only' } }),
    log({ created_at: ago(30), page: '/old', error: { name: 'E', message: 'yesterday' } }),
    log({ level: 'info', page: '/info' }),
  ]);
}

async function seedApi() {
  const hourStart = new Date(Math.floor(Date.now() / HOUR) * HOUR);
  const stat = (op_key: string, requests: number, errors: number, over: Record<string, unknown> = {}) => ({
    granularity: 'HOUR',
    bucket_start: hourStart,
    op_key,
    requests,
    errors,
    expires_at: FAR,
    ...over,
  });
  await GraphqlOperationStatModel.insertMany([
    stat('op-pods', 100, 5),
    stat('op-pods', 50, 5, { bucket_start: new Date(hourStart.getTime() - HOUR) }),
    stat('op-quiet', 10, 0),
    stat('op-nameless', 0, 2),
    stat('*', 160, 12),
    stat('op-old', 10, 9, { bucket_start: new Date(hourStart.getTime() - 40 * HOUR) }),
    stat('op-minute', 10, 9, { granularity: 'MINUTE' }),
  ]);
  await GraphqlOperationModel.create({ op_key: 'op-pods', name: 'PodDetails', type: 'QUERY', first_seen_at: ago(5), last_seen_at: ago(0), expires_at: FAR });
}

describe('clampHours', () => {
  it.each([
    [undefined, 24],
    [null, 24],
    [0, 1],
    [-5, 1],
    [Number.NaN, 1],
    [6.9, 6],
    [10_000, 720],
  ])('%p → %p', (input, expected) => {
    expect(clampHours(input)).toBe(expected);
  });
});

describe('runtimeHealthService.overview', () => {
  it('counts errors, crashes and warnings per app in this environment and window', async () => {
    await seedLogs();
    process.env.RELEASE_SHA = 'f3aac70ec';
    const overview = await runtimeHealthService.overview();
    delete process.env.RELEASE_SHA;

    expect(overview).toMatchObject({ environment: 'localhost', hours: 24, release: 'f3aac70ec', totalErrors: 5, totalCrashes: 3 });
    expect(overview.apps).toEqual([
      { source: 'mWeb', errors: 3, crashes: 2, warnings: 1, lastSeenAt: expect.any(String), latestRelease: '1.87.0' },
      { source: 'mobileApp:ios', errors: 2, crashes: 1, warnings: 0, lastSeenAt: expect.any(String), latestRelease: null },
    ]);
  });

  it('ranks failing pages by errors with their newest message', async () => {
    await seedLogs();
    const { failedRoutes } = await runtimeHealthService.overview();
    expect(failedRoutes).toEqual([
      { source: 'mWeb', page: '/pods/:id', errors: 3, lastMessage: 'x is undefined', lastSeenAt: expect.any(String) },
      { source: 'mobileApp:ios', page: '/wallet', errors: 2, lastMessage: 'native crash', lastSeenAt: expect.any(String) },
    ]);
  });

  it('draws an hourly trend up to 48 hours, gap-filled, and a daily one past that', async () => {
    await seedLogs();
    const hourly = (await runtimeHealthService.overview(24)).trend;
    expect(hourly.length).toBeGreaterThanOrEqual(24);
    expect(hourly.every((point) => /T\d{2}:00:00\.000Z$/.test(point.bucket))).toBe(true);
    expect(hourly.reduce((sum, point) => sum + point.errors, 0)).toBe(5);
    expect(hourly.reduce((sum, point) => sum + point.crashes, 0)).toBe(3);

    const daily = (await runtimeHealthService.overview(72)).trend;
    expect(daily.every((point) => /^\d{4}-\d{2}-\d{2}$/.test(point.bucket))).toBe(true);
    expect(daily.length).toBeGreaterThanOrEqual(3);
    // The 30-hour-old error is inside a 72-hour window.
    expect(daily.reduce((sum, point) => sum + point.errors, 0)).toBe(6);
  });

  it('lists the GraphQL operations that failed most, by name, from hourly rollups in the window', async () => {
    await seedApi();
    const { apiFailures } = await runtimeHealthService.overview(24);
    expect(apiFailures).toEqual([
      { operation: 'PodDetails', errors: 10, requests: 150, errorRate: 0.0667 },
      { operation: 'op-nameless', errors: 2, requests: 0, errorRate: 0 },
    ]);
  });

  it('lists this environment’s latest deployments, and is empty but whole with no data', async () => {
    const empty = await runtimeHealthService.overview(1);
    expect(empty).toMatchObject({ hours: 1, totalErrors: 0, totalCrashes: 0, apps: [], failedRoutes: [], apiFailures: [], deployments: [] });
    expect(empty.trend.every((point) => point.errors === 0 && point.crashes === 0)).toBe(true);

    await RuntimeDeploymentModel.create({ environment: 'localhost', release: 'abcdef1', run_id: '7', status: 'HEALTHY', started_at: ago(1) });
    expect((await runtimeHealthService.overview()).deployments.map((d) => d.release)).toEqual(['abcdef1']);
  });

  it('shows a failing page whose errors carried no message with none', async () => {
    await TelemetryLogModel.create(log({ page: '/silent' }));
    const { failedRoutes } = await runtimeHealthService.overview();
    expect(failedRoutes).toEqual([{ source: 'mWeb', page: '/silent', errors: 1, lastMessage: null, lastSeenAt: expect.any(String) }]);
  });
});

describe('runtimeHealthService.routeErrors', () => {
  it('returns the newest errors on one page of one app, trimmed, and never who hit them', async () => {
    const stack = Array.from({ length: 12 }, (_, i) => `    at frame${i} (app.js:${i})`).join('\n');
    await TelemetryLogModel.insertMany([
      log({ error: { name: 'TypeError', message: 'newest', stack }, client: { app_version: '1.87.0' }, url: '/pods/abc', created_at: ago(1), user: { id: 'u1', email: 'a@b.c', phone: '+911234567890' }, ip: '10.1.2.3' }),
      log({ app: 'server', platform: 'server', source: 'server', component: 'resolver', data: { release: 'f3aac70ec' }, created_at: ago(2) }),
      log({ component: 'NoMessage', created_at: ago(3) }),
      log({ component: 'OddRelease', created_at: ago(4), data: { release: 42 } }),
      log({ level: 'warn', created_at: ago(1) }),
      log({ page: '/other', created_at: ago(1) }),
    ]);
    const samples = await runtimeHealthService.routeErrors(' mWeb ', '/pods/:id');
    expect(samples).toHaveLength(3);
    expect(samples[2]).toMatchObject({ message: 'OddRelease', release: null });
    expect(samples[0]).toEqual({
      id: expect.any(String),
      message: 'newest',
      name: 'TypeError',
      stack: stack.split('\n').slice(0, 8).join('\n'),
      release: '1.87.0',
      url: '/pods/abc',
      createdAt: expect.any(String),
    });
    expect(samples[1]).toMatchObject({ message: 'NoMessage', name: null, stack: null, release: null, url: null });
    expect(JSON.stringify(samples)).not.toMatch(/a@b\.c|\+911234567890|10\.1\.2\.3/);

    const server = await runtimeHealthService.routeErrors('server', '/pods/:id', 24);
    expect(server[0]).toMatchObject({ message: 'resolver', release: 'f3aac70ec' });
  });

  it.each([
    ['an empty source', '  ', '/pods/:id'],
    ['an over-long page', 'mWeb', `/${'x'.repeat(300)}`],
  ])('refuses %s', async (_label, source, page) => {
    await expect(runtimeHealthService.routeErrors(source, page)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });
});
