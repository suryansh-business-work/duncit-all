/** A fake API for the apps scripts: each operation answered by name, every call recorded. */
import { vi } from 'vitest';

export type Reply = unknown | ((variables: Record<string, unknown>) => unknown);

export class Refusal {
  constructor(
    readonly message: string,
    readonly code?: string,
    readonly details: Record<string, unknown> = {},
  ) {}
}

export interface Sent {
  op: string;
  variables: Record<string, unknown>;
  headers: Record<string, string>;
}

export function stubApi(replies: Record<string, Reply>) {
  const sent: Sent[] = [];
  const fetchMock = vi.fn(async (_url: string, init: { body: string; headers: Record<string, string> }) => {
    const { query, variables } = JSON.parse(init.body) as { query: string; variables: Record<string, unknown> };
    const op = /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? '';
    sent.push({ op, variables, headers: init.headers });
    const reply = replies[op];
    const value = typeof reply === 'function' ? (reply as (v: Record<string, unknown>) => unknown)(variables) : reply;
    if (value instanceof Refusal) return { status: 200, json: async () => ({ errors: [{ message: value.message, extensions: value.code ? { code: value.code, ...value.details } : undefined }] }) };
    if (value === undefined) return { status: 500, json: async () => ({ errors: [{ message: `no reply for ${op}` }] }) };
    return { status: 200, json: async () => ({ data: value }) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, sent, ops: () => sent.map((call) => call.op) };
}

/** Lets every pending promise callback run. */
export const settle = async (rounds = 6): Promise<void> => {
  for (let index = 0; index < rounds; index += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
};
