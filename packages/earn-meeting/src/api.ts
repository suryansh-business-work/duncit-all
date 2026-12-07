import type { GraphqlErrorLike } from '@duncit/captcha';

/**
 * One GraphQL POST, without a client.
 *
 * The role pages are static Astro: no Apollo, no session, no store. Every
 * operation the booking sends is public, so a fetch is the whole of it.
 */

/** A refusal the page can explain: the server's own sentence and its code. */
export class BookingApiError extends Error {
  readonly code: string | null;
  /** The form field the refusal is about, when the server named one. */
  readonly field: string | null;
  readonly errors: readonly GraphqlErrorLike[];

  constructor(message: string, errors: readonly BookingGraphqlError[] = []) {
    super(message);
    this.name = 'BookingApiError';
    this.errors = errors;
    const { code, field } = errors[0]?.extensions ?? {};
    this.code = typeof code === 'string' ? code : null;
    this.field = typeof field === 'string' ? field : null;
  }
}

type BookingGraphqlError = GraphqlErrorLike & { message?: string; extensions?: { code?: unknown; field?: unknown } };

interface GraphqlBody<T> {
  data?: T | null;
  errors?: BookingGraphqlError[];
}

/**
 * Sends `query` and resolves its data. Rejects with a BookingApiError carrying
 * the server's message (already written for the visitor), or `fallback` when
 * the request never got an answer.
 */
export async function gqlRequest<T>(url: string, query: string, variables: Record<string, unknown>, fallback: string): Promise<T> {
  let body: GraphqlBody<T>;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    body = (await res.json()) as GraphqlBody<T>;
  } catch {
    throw new BookingApiError(fallback);
  }
  if (body.errors?.length) throw new BookingApiError(body.errors[0].message || fallback, body.errors);
  if (!body.data) throw new BookingApiError(fallback);
  return body.data;
}

/** The GraphQL errors behind a failure, for code lookups such as the captcha's; none for anything else. */
export const errorsOf = (error: unknown): readonly GraphqlErrorLike[] => (error instanceof BookingApiError ? error.errors : []);

/** What to show for any failure: the server's sentence when it sent one. */
export const errorText = (error: unknown, fallback: string): string =>
  error instanceof BookingApiError ? error.message : fallback;
