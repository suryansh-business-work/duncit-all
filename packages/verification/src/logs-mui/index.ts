/**
 * `@duncit/verification/logs` — the verification trail table, for the portals
 * that show it (Onboarding › Verification › Logs, admin user details). A subpath
 * of its own because it needs @duncit/table, which mWeb and the partner cards
 * do not carry.
 */
export { default as VerificationLogsTable } from './VerificationLogsTable';
export { verificationLogColumns } from './logColumns';
export { VERIFICATION_LOGS_TABLE } from './queries';
/** The verification bundle's `t`, for a portal page that names vendors, checks or outcomes. */
export { useTranslation as useVerificationTranslation } from '../mui/i18n';
