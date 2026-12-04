import { currentRelease, otelResourceAttributes, UNKNOWN_RELEASE } from '../../release';

const ORIGINAL = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL };
});

describe('currentRelease', () => {
  it('is the git sha the deploy wrote into RELEASE_SHA, trimmed and lowercased', () => {
    process.env.RELEASE_SHA = '  ABCDEF1234567890ABCDEF1234567890ABCDEF12 \n';
    expect(currentRelease()).toBe('abcdef1234567890abcdef1234567890abcdef12');
  });

  it('accepts a short sha', () => {
    process.env.RELEASE_SHA = 'f3aac70';
    expect(currentRelease()).toBe('f3aac70');
  });

  it.each([
    ['unset', undefined],
    ['empty', ''],
    ['too short', 'abc12'],
    ['too long', 'a'.repeat(41)],
    ['not hex', 'release-2026-12-02'],
    ['an injected string', 'deadbeef<script>'],
  ])('reads as unknown when %s', (_label, value) => {
    if (value === undefined) delete process.env.RELEASE_SHA;
    else process.env.RELEASE_SHA = value;
    expect(currentRelease()).toBe(UNKNOWN_RELEASE);
  });
});

describe('otelResourceAttributes', () => {
  it('names the service, its version, the environment and the release', () => {
    process.env.RELEASE_SHA = 'f3aac70ec';
    process.env.OTEL_SERVICE_NAME = 'duncit-server-staging';
    process.env.APP_ENV = 'staging';
    expect(otelResourceAttributes()).toEqual({
      'service.name': 'duncit-server-staging',
      'service.version': 'f3aac70ec',
      'deployment.environment': 'staging',
      'deployment.release': 'f3aac70ec',
    });
  });

  it('falls back to the default service name, NODE_ENV and then production', () => {
    delete process.env.OTEL_SERVICE_NAME;
    delete process.env.APP_ENV;
    delete process.env.RELEASE_SHA;
    process.env.NODE_ENV = 'test';
    expect(otelResourceAttributes()).toMatchObject({
      'service.name': 'duncit-server',
      'service.version': UNKNOWN_RELEASE,
      'deployment.environment': 'test',
    });
    delete process.env.NODE_ENV;
    expect(otelResourceAttributes()['deployment.environment']).toBe('production');
  });
});
