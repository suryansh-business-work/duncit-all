/**
 * What Intel never reads from a live database, whatever a connector's settings
 * say: sign-in data, secrets, payments and bank data, staff pay, identity
 * papers, private messages and Intel's own records. Everything else may be read
 * automatically, so a new collection works without anyone opening Settings,
 * which is why these rules go by name and lean towards protecting too much.
 *
 * Fields have their own rule: a safe collection can still hold a bank account
 * or an identity number (a host, a venue), so those fields are never returned
 * and a query may not filter, sort, group or rename by them.
 */

export const PROTECTED_REASONS = ['SIGN_IN', 'SECRET', 'PAYMENT', 'STAFF', 'IDENTITY', 'PRIVATE', 'SYSTEM'] as const;
export type ProtectedReason = (typeof PROTECTED_REASONS)[number];

/** First match wins. Names are matched in lower case, without Duncit Lite's `lite_` prefix. */
const RULES: ReadonlyArray<{ reason: ProtectedReason; patterns: readonly RegExp[] }> = [
  { reason: 'SYSTEM', patterns: [/^system\./, /^intel_/, /dataclone/, /^db_?(?:backup|restore)/, /change_?log/, /audit/, /telemetry/, /graphqltrace/, /schedulerlease/] },
  {
    reason: 'SECRET',
    patterns: [/^env/, /api_?key/, /token/, /secret/, /credential/, /^push_?(?:key|subscription)/, /signing/, /commsprovider/, /partnerintegration/, /social_?accounts$/, /pendingconnect/, /connections?$/, /mail_?automation/, /gmail/, /webhook/, /^mcp/, /run_?settings$/, /googleanalyticssites/],
  },
  { reason: 'SIGN_IN', patterns: [/otp/, /one_?time_?code/, /login/, /sessions?$/, /truecaller/, /portal_?security/, /auth_?request/, /password/] },
  { reason: 'PAYMENT', patterns: [/payment/, /payout/, /refund/, /wallet/, /withdraw/, /bank/, /settlement/, /sendmoney/, /gift_?card/, /razorpay/] },
  { reason: 'STAFF', patterns: [/^hr_/, /payroll/, /salar/, /compensation/, /employee_?expense/, /jobapplication/, /interview/] },
  { reason: 'IDENTITY', patterns: [/user_?verification/, /kyc/, /^contracts$/, /user_?address/, /passport/, /aadh/] },
  {
    reason: 'PRIVATE',
    patterns: [/message/, /chat/, /conversation/, /staffcall/, /thread/, /email_?log/, /communication_?log/, /gateway_?log/, /contact_?(?:sync|match|invite)/, /user_?notification/, /memor(?:y|ies)/, /sos_?alert/, /askduncitaction/, /auto_?repl/],
  },
];

/** Why a collection is never read by Intel, or null when it may be. */
export function protectedReason(collection: string): ProtectedReason | null {
  const name = collection.toLowerCase().replace(/^lite_/, '');
  return RULES.find((rule) => rule.patterns.some((pattern) => pattern.test(name)))?.reason ?? null;
}

const REASON_TEXT: Record<ProtectedReason, string> = {
  SIGN_IN: 'sign-in data is always protected',
  SECRET: 'keys and secrets are always protected',
  PAYMENT: 'payments, wallets and bank data are always protected',
  STAFF: 'staff pay and hiring records are always protected',
  IDENTITY: 'identity papers and home addresses are always protected',
  PRIVATE: 'private messages are always protected',
  SYSTEM: 'system records are always protected',
};

export const protectedText = (reason: ProtectedReason): string => REASON_TEXT[reason];

/** Parts of a field name that are only ever a credential, a card, a bank account or an identity number. */
const SENSITIVE_PARTS: readonly RegExp[] = [/password/i, /passwd/i, /secret/i, /token/i, /credential/i, /api_?key/i, /private_?key/i, /card_?number/i, /account_?number/i, /ifsc/i, /aadh?aar/i, /aadhar/i, /passport/i, /cvv/i, /hash$/i, /otp$/i, /^otp/i];
/** Short words that only count on their own: `pin` but not `pincode`, `pan` but not `company`. */
const SENSITIVE_WORDS = new Set(['pass', 'pin', 'mpin', 'otp', 'salt', 'session', 'sessions', 'refresh', 'pan', 'upi', 'vpa', 'iban', 'bank', 'sealed']);

const wordsOf = (name: string): string[] =>
  name
    .replaceAll(/([a-z\d])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z\d]+/);

/** Whether one field name (a single segment of a path) holds something a query may never use. */
export const isSensitiveField = (name: string): boolean => SENSITIVE_PARTS.some((part) => part.test(name)) || wordsOf(name).some((word) => SENSITIVE_WORDS.has(word));
