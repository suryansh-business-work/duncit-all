/**
 * What one SigNoz question may ask for. The service checks these and the MCP
 * tools advertise them (catalog/docs/signoz.docs.ts), so the two cannot drift.
 */
export const SIGNOZ_LIMITS = {
  /** With no `from`, this far back from `to`. */
  defaultHours: 24,
  /** SigNoz keeps logs for weeks; one question spans at most this many days. */
  maxRangeDays: 31,
  /** A clock a little ahead is a clock, not a request for the future. */
  futureSkewMs: 10 * 60 * 1000,
  maxLimit: 200,
  defaultLimit: 50,
  maxOffset: 10_000,
  surfaceChars: 64,
  textChars: 200,
  nameChars: 120,
} as const;
