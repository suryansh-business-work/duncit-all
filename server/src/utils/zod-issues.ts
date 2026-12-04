import type { z } from 'zod';

/** Every problem zod found, as one line a person (or an AI client) can act on: `field: message; …`. */
export function issuesText(error: z.ZodError): string {
  return error.issues.map((issue) => (issue.path.length ? `${issue.path.join('.')}: ${issue.message}` : issue.message)).join('; ');
}
