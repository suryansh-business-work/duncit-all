import { useCallback, useState } from 'react';
import { useTranslation } from '@duncit/app-settings';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import type { StatusColorMap } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';

export type Translate = ReturnType<typeof useTranslation>['t'];

/** Where the pages of this section live. */
export const OPENWA_PATHS = {
  dashboard: '/openwa',
  chats: '/openwa/chats',
  events: '/openwa/events',
  coverage: '/openwa/coverage',
  run: '/openwa/run',
  analytics: '/openwa/analytics',
  audit: '/openwa/audit',
  settings: '/openwa/settings',
} as const;

export const VERIFICATION_COLORS: StatusColorMap = { VERIFIED: 'success', PARTIALLY_VERIFIED: 'warning', UNVERIFIED: 'error', UNSUPPORTED: 'default', NO_DATA: 'info' };
export const CAPABILITY_COLORS: StatusColorMap = { IMPLEMENTED: 'success', EXISTING: 'info', EXCLUDED: 'default', UNASSESSED: 'warning' };
export const ACCESS_COLORS: StatusColorMap = { READ: 'info', WRITE: 'warning', DESTRUCTIVE: 'error' };
export const STATE_COLORS: StatusColorMap = { OK: 'success', WARN: 'warning', FAIL: 'error', REFUSED: 'warning', FAILED: 'error', CONNECTED: 'success', REGISTERED: 'success', CREATED: 'success', UPDATED: 'success', NOT_CONFIGURED: 'default' };

const label = (labels: Record<string, string>, value: string | null | undefined): string => labels[value ?? ''] ?? value ?? '';

/** VERIFIED … NO_DATA in words. UNVERIFIED says the chat could not be read, never that it is empty. */
export function verificationLabel(value: string | null | undefined, t: Translate): string {
  return label(
    {
      VERIFIED: t('openwa.verification.verified'),
      PARTIALLY_VERIFIED: t('openwa.verification.partial'),
      UNVERIFIED: t('openwa.verification.unverified'),
      UNSUPPORTED: t('openwa.verification.unsupported'),
      NO_DATA: t('openwa.verification.noData'),
    },
    value
  );
}

export function capabilityStatusLabel(value: string, t: Translate): string {
  return label(
    {
      IMPLEMENTED: t('openwa.capabilityStatus.implemented'),
      EXISTING: t('openwa.capabilityStatus.existing'),
      EXCLUDED: t('openwa.capabilityStatus.excluded'),
      UNASSESSED: t('openwa.capabilityStatus.unassessed'),
    },
    value
  );
}

export function accessLabel(value: string | null | undefined, t: Translate): string {
  return label({ READ: t('openwa.access.read'), WRITE: t('openwa.access.write'), DESTRUCTIVE: t('openwa.access.destructive') }, value);
}

/** A check's state, an audit outcome or a webhook's registration. */
export function stateLabel(value: string | null | undefined, t: Translate): string {
  return label(
    {
      OK: t('openwa.state.ok'),
      WARN: t('openwa.state.warn'),
      FAIL: t('openwa.state.fail'),
      REFUSED: t('openwa.state.refused'),
      FAILED: t('openwa.state.failed'),
      CREATED: t('openwa.state.created'),
      UPDATED: t('openwa.state.updated'),
      REGISTERED: t('openwa.state.registered'),
      NOT_CONFIGURED: t('openwa.state.notConfigured'),
    },
    value
  );
}

export function viaLabel(value: string, t: Translate): string {
  return label({ PORTAL: t('openwa.via.portal'), MCP: t('openwa.via.mcp'), SYSTEM: t('openwa.via.system') }, value);
}

export function directionLabel(value: string, t: Translate): string {
  return label({ IN: t('openwa.direction.in'), OUT: t('openwa.direction.out') }, value);
}

/** Yes or No for a flag that may be unknown (null): unknown says so. */
/** A capability's last real run through the runner (90 days of the audit log): the later of its last OK and last failure. */
export function lastRunLabel(
  row: { last_ok_at?: string | null; last_failed_at?: string | null; last_failure?: string | null },
  t: Translate,
  formatDateTime: (value: string) => string
): string {
  const { last_ok_at: ok, last_failed_at: failed } = row;
  if (failed && (!ok || failed > ok)) return t('openwa.coverage.lastFailed', { vars: { time: formatDateTime(failed), reason: row.last_failure ?? t('openwa.unknown') } });
  if (ok) return t('openwa.coverage.lastOk', { vars: { time: formatDateTime(ok) } });
  return t('openwa.coverage.neverRun');
}

/** A percentage as the coverage pages show it. */
export const pctLabel = (value: number, t: Translate): string => t('openwa.coverage.pct', { vars: { value } });

export function flagLabel(value: boolean | null | undefined, t: Translate): string {
  if (value == null) return t('openwa.unknown');
  return value ? t('openwa.yes') : t('openwa.no');
}

/** The choices of an account picker: the "any / first" entry, then each linked account by name, number and status. */
export function accountOptions(accounts: readonly { id: string; name?: string | null; phone?: string | null; status: string }[], first: string, firstLabel: string, t: Translate) {
  return [
    { value: first, label: firstLabel },
    ...accounts.map((account) => ({ value: account.id, label: t('openwa.accountOption', { vars: { name: account.name ?? account.id, phone: account.phone ?? '', status: account.status } }) })),
  ];
}

/** A picked date and time as the server takes it; nothing when none was picked. */
export const isoOf = (date: Date | null | undefined): string | undefined => (date && !Number.isNaN(date.getTime()) ? date.toISOString() : undefined);

/** A JSON answer laid out to read; text that is not JSON is shown as it came. */
export function prettyJson(text: string | null | undefined): string {
  if (!text) return '';
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** Run one action, say how it went, and know which one is under way. */
export function useAction() {
  const { t } = useTranslation();
  const [pending, setPending] = useState('');
  const run = useCallback(
    async <T>(id: string, work: () => Promise<T>, done: string): Promise<T | undefined> => {
      setPending(id);
      let result: T | undefined;
      try {
        result = await work();
        if (done) notifySuccess(done);
      } catch (error) {
        notifyError(parseApiError(error, t('openwa.actionFailed')));
      }
      setPending('');
      return result;
    },
    [t]
  );
  return { run, pending };
}
