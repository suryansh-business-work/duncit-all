import { sessionSpecSchema, type SessionSpec } from '../../src/browser/spec.ts';

export const SESSION_ID = 'a1b2c3d4e5f6a1b2c3d4e5f6';
export const START_URL = 'https://app.duncit.test/home';

type Section<K extends keyof SessionSpec> = Partial<SessionSpec[K]>;

export interface SpecChanges extends Partial<Omit<SessionSpec, 'device' | 'policy' | 'privacy' | 'limits'>> {
  device?: Section<'device'>;
  policy?: Section<'policy'>;
  privacy?: Section<'privacy'>;
  limits?: Section<'limits'>;
}

/** A valid session spec, read through the schema the API server's request is read through. */
export function specOf(changes: SpecChanges = {}): SessionSpec {
  const { device, policy, privacy, limits, ...rest } = changes;
  return sessionSpecSchema.parse({
    id: SESSION_ID,
    browser: 'chromium',
    start_url: START_URL,
    device: { width: 390, height: 844, scale: 2, mobile: true, touch: true, ...device },
    policy: { navigation_hosts: ['app.duncit.test'], resource_hosts: ['cdn.duncit.test'], read_only: false, ...policy },
    privacy: { ...privacy },
    limits: { idle_ms: 60_000, max_ms: 600_000, ...limits },
    ...rest,
  });
}
