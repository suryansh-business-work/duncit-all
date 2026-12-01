/**
 * A failure the API server is allowed to see: a stable code and a sentence with
 * no page content, no address and no secret in it. Anything else that throws
 * inside the worker is answered as INTERNAL and only logged here.
 */
export class WorkerError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'WorkerError';
    this.code = code;
    this.status = status;
  }
}

export const notFound = (what: string): WorkerError => new WorkerError('NOT_FOUND', `${what} not found`, 404);
export const conflict = (code: string, message: string): WorkerError => new WorkerError(code, message, 409);

/** The first line of any error, without the call log Playwright appends. */
export function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split('\n', 1).join('').slice(0, 300);
}
