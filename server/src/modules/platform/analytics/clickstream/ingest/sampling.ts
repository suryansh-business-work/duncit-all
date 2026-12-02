/**
 * Session sampling, decided the same way on the device and on the server: a
 * session is in the sample when the FNV-1a hash of its id, as a fraction of
 * 2^32, is below the rate. Deterministic, so a session is either fully in or
 * fully out, and the server can drop what an old build should not have sent.
 *
 * The device's copy is in `@duncit/user-core` (analytics/clickstream/sampling.ts);
 * server/src imports no `@duncit/*` package, so a unit test checks both agree.
 */
import { fnv1a } from '../../../../../utils/fnv1a';

export { fnv1a };

const TWO_TO_32 = 0x1_0000_0000;

export function inSample(id: string, rate: number): boolean {
  if (rate >= 1) return true;
  if (rate <= 0) return false;
  return fnv1a(id) / TWO_TO_32 < rate;
}
