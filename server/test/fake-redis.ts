/**
 * The Redis commands the one-time-code store uses, in memory, with the same answers
 * and the same expiry rules. `TEST_REDIS_URL` runs the same suites against a real one.
 */
import Redis from 'ioredis';

type Value = string | Map<string, string>;
interface Entry {
  value: Value;
  expiresAt: number;
}

export class FakeRedis {
  private readonly entries = new Map<string, Entry>();
  /** Set to make every command fail, as a full or hung Redis does. */
  failWith: Error | null = null;

  private live(key: string): Entry | undefined {
    if (this.failWith) throw this.failWith;
    const entry = this.entries.get(key);
    if (entry && entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry;
  }

  private hash(key: string): Map<string, string> {
    const entry = this.live(key);
    if (entry) return entry.value as Map<string, string>;
    const value = new Map<string, string>();
    this.entries.set(key, { value, expiresAt: Infinity });
    return value;
  }

  private add(key: string, by: number): number {
    const entry = this.live(key);
    const next = Number(entry?.value ?? 0) + by;
    this.entries.set(key, { value: String(next), expiresAt: entry?.expiresAt ?? Infinity });
    return next;
  }

  async get(key: string) {
    return (this.live(key)?.value as string | undefined) ?? null;
  }
  async mget(...keys: string[]) {
    return keys.map((key) => (this.live(key)?.value as string | undefined) ?? null);
  }
  async set(key: string, value: string, unit: 'PX' | 'EX', amount: number, only?: 'NX' | 'XX') {
    const exists = Boolean(this.live(key));
    if ((only === 'NX' && exists) || (only === 'XX' && !exists)) return null;
    this.entries.set(key, { value: String(value), expiresAt: Date.now() + amount * (unit === 'EX' ? 1000 : 1) });
    return 'OK';
  }
  async pttl(key: string) {
    const entry = this.live(key);
    if (!entry) return -2;
    return entry.expiresAt === Infinity ? -1 : entry.expiresAt - Date.now();
  }
  async pexpire(key: string, ms: number) {
    const entry = this.live(key);
    if (!entry) return 0;
    entry.expiresAt = Date.now() + ms;
    return 1;
  }
  async expire(key: string, seconds: number) {
    return this.pexpire(key, seconds * 1000);
  }
  async incr(key: string) {
    return this.add(key, 1);
  }
  async decr(key: string) {
    return this.add(key, -1);
  }
  async del(...keys: string[]) {
    return keys.filter((key) => this.live(key) && this.entries.delete(key)).length;
  }
  async hincrby(key: string, field: string, by: number) {
    const hash = this.hash(key);
    const next = Number(hash.get(field) ?? 0) + by;
    hash.set(field, String(next));
    return next;
  }
  async hgetall(key: string) {
    const entry = this.live(key);
    return entry ? Object.fromEntries(entry.value as Map<string, string>) : {};
  }
  async zadd(key: string, score: number, member: string) {
    this.hash(key).set(member, String(score));
    return 1;
  }
  async zrangebyscore(key: string, min: number, _max: string) {
    const entry = this.live(key);
    if (!entry) return [];
    return [...(entry.value as Map<string, string>)].filter(([, score]) => Number(score) >= min).map(([member]) => member);
  }
  async keys(pattern: string) {
    const shape = new RegExp(`^${pattern.replaceAll('*', '.*')}$`);
    return [...this.entries.keys()].filter((key) => shape.test(key) && this.live(key));
  }
  /** Two pages, so a caller that stops at the first one is caught. */
  async scan(cursor: string, _match: 'MATCH', pattern: string, _count: 'COUNT', _size: number) {
    const keys = await this.keys(pattern);
    const half = Math.ceil(keys.length / 2);
    return cursor === '0' ? ['1', keys.slice(0, half)] : ['0', keys.slice(half).concat(keys.slice(0, half))];
  }
  async flushdb() {
    this.entries.clear();
    return 'OK';
  }

  /** Commands queued and run together; one that fails reports it in its own place, as Redis does. */
  multi() {
    const steps: Array<() => Promise<unknown>> = [];
    const exec = () =>
      Promise.all(
        steps.map((step) => step().then((value) => [null, value], (error: Error) => [error, null]))
      );
    const chain: unknown = new Proxy(
      {},
      {
        get: (_target, name: string) => {
          if (name === 'exec') return exec;
          return (...args: unknown[]) => {
            steps.push(() => (this as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[name](...args));
            return chain;
          };
        },
      }
    );
    return chain;
  }
}

/** A real Redis when TEST_REDIS_URL names one (an empty, throwaway one: it is flushed), else the fake. */
export const testRedis = (): FakeRedis =>
  process.env.TEST_REDIS_URL ? (new Redis(process.env.TEST_REDIS_URL) as unknown as FakeRedis) : new FakeRedis();
