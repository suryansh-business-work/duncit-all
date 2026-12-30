import { Client } from '@opensearch-project/opensearch';

/** How long a search may take before the caller is told it is unavailable. */
const REQUEST_TIMEOUT_MS = 3_000;
/** Bulk writes and index management run in the background and may take longer. */
export const BACKGROUND_TIMEOUT_MS = 60_000;

let client: Client | null = null;

const env = (key: string): string => process.env[key]?.trim() ?? '';

/**
 * Whether this stack has an OpenSearch at all. The address and credentials are
 * infrastructure, written on the host (infra/opensearch/README.md), never a Tech
 * portal value. Unset (local dev, tests, production until it is rolled out) every
 * search stays in MongoDB exactly as before.
 */
export const searchConfigured = (): boolean => env('OPENSEARCH_URL') !== '';

/** Keeps each environment's indexes apart, whatever cluster it points at. */
export const indexPrefix = (): string => env('OPENSEARCH_INDEX_PREFIX') || 'duncit-local';

/** The one pooled, keep-alive client of this process. */
export function searchClient(): Client {
  if (client) return client;
  const ca = env('OPENSEARCH_CA_BASE64');
  const username = env('OPENSEARCH_USERNAME');
  client = new Client({
    node: env('OPENSEARCH_URL'),
    requestTimeout: REQUEST_TIMEOUT_MS,
    maxRetries: 1,
    ...(username ? { auth: { username, password: env('OPENSEARCH_PASSWORD') } } : {}),
    ...(ca ? { ssl: { ca: Buffer.from(ca, 'base64').toString('utf8') } } : {}),
  });
  return client;
}

/** Close the connection pool; the next use opens a new one. */
export async function closeSearchClient(): Promise<void> {
  const open = client;
  client = null;
  await open?.close();
}
