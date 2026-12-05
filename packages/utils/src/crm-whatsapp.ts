import type { CrmTone } from './crm-quality-labels';

/**
 * CRM › Tools › WhatsApp Lead Generator: the link step's timing rules, the
 * connection's and the extraction's status words and tones, and the progress
 * figure. Shared by the CRM portal and the Duncit CRM app, so both link,
 * resume and report an extraction the same way.
 */

/** How often the live status + QR are re-read while a scan is pending. */
export const WA_POLL_MS = 3000;
/**
 * A session with no QR after this long is treated as stuck and restarted once. It outlasts the
 * gateway's own start deadline (a 2-minute WhatsApp Web boot window plus 30 s), so a slow but
 * healthy boot is never cut short.
 */
export const WA_STUCK_RESTART_MS = 180_000;
/** Automatic restarts per visit for a start that failed (e.g. `auth timeout`) before it is left to the user. */
export const WA_MAX_ERROR_RESTARTS = 2;
/** How often a running extraction's progress is re-read. */
export const WA_EXTRACTION_POLL_MS = 2000;

export interface WaStatusView {
  labelKey: string;
  tone: CrmTone;
}

const CONNECTION_VIEW: Readonly<Record<string, WaStatusView>> = {
  CONNECTED: { labelKey: 'crm.tools.statusConnected', tone: 'success' },
  CONNECTING: { labelKey: 'crm.tools.statusConnecting', tone: 'warning' },
  ERROR: { labelKey: 'crm.tools.statusError', tone: 'error' },
};
const DISCONNECTED_VIEW: WaStatusView = { labelKey: 'crm.tools.statusDisconnected', tone: 'default' };

/** The gateway session's status chip; anything unknown reads as Disconnected. */
export const waConnectionStatusView = (status: string): WaStatusView => CONNECTION_VIEW[status] ?? DISCONNECTED_VIEW;

const EXTRACTION_VIEW: Readonly<Record<string, WaStatusView>> = {
  RUNNING: { labelKey: 'crm.tools.extractionRunning', tone: 'warning' },
  DONE: { labelKey: 'crm.tools.extractionDone', tone: 'success' },
  FAILED: { labelKey: 'crm.tools.extractionFailed', tone: 'error' },
};
const CANCELLED_VIEW: WaStatusView = { labelKey: 'crm.tools.extractionCancelled', tone: 'default' };

/** An extraction job's title and tone; anything unknown reads as Cancelled (stopped, not failed). */
export const waExtractionView = (status: string): WaStatusView => EXTRACTION_VIEW[status] ?? CANCELLED_VIEW;

/** Contacts processed as a whole percentage of the total (0 until the total is known). */
export const waExtractionPercent = (job: { total: number; processed: number }): number =>
  job.total > 0 ? Math.round((job.processed / job.total) * 100) : 0;

/** A linked WhatsApp account, or one being linked, as the screens read it. */
export interface WaAccountState {
  id: string;
  status: string;
  /** A number is linked, whether it is connected right now or not. */
  is_linked: boolean;
  /** Set while the account should be connected; a person who disconnects it clears it. */
  connected_at?: string | null;
}

export interface WaAccountStart {
  id: string;
  restart: boolean;
}

const isConnected = (account: WaAccountState): boolean => account.status === 'CONNECTED';
const isConnecting = (account: WaAccountState): boolean => account.status === 'CONNECTING';
const isDown = (account: WaAccountState): boolean => account.status === 'DISCONNECTED' || account.status === 'ERROR';

const toStart = (account: WaAccountState): WaAccountStart => ({ id: account.id, restart: account.status === 'ERROR' });

/**
 * What the Lead Generator starts by itself when it opens. An account that dropped on its own is
 * connected again. When nothing is connected or connecting the first account is started, so its QR is
 * on screen without anyone pressing anything. Otherwise nothing: a person disconnected what is off.
 */
export function waAccountsToStart(accounts: readonly WaAccountState[]): WaAccountStart[] {
  const dropped = accounts.filter((account) => account.is_linked && account.connected_at && isDown(account));
  if (dropped.length > 0) return dropped.map(toStart);
  if (accounts.some((account) => isConnected(account) || isConnecting(account))) return [];
  return accounts.slice(0, 1).map(toStart);
}

/** True once the accounts are known and none of them is connected. */
export const waNoneConnected = (accounts: readonly Pick<WaAccountState, 'status'>[]): boolean =>
  accounts.length > 0 && !accounts.some((account) => account.status === 'CONNECTED');

/**
 * Which account the QR panel is about, and the accounts listed as linked. With one connected, the
 * panel is only there for an account being linked; with none, it is always there.
 */
export function waAccountsView<T extends WaAccountState>(accounts: readonly T[]): { linking: T | null; linked: T[] } {
  const being = accounts.find((account) => !account.is_linked && (isConnecting(account) || account.status === 'ERROR'));
  const only = accounts.some(isConnected) ? undefined : (accounts.find(isConnecting) ?? accounts.at(0));
  const linking = being ?? only ?? null;
  return { linking, linked: accounts.filter((account) => account.is_linked && account.id !== linking?.id) };
}

/** An account in words: its profile name and number, its number alone, or `unnamed`. */
export function waAccountLabel(account: { name?: string | null; phone?: string | null }, unnamed: string): string {
  const number = account.phone ? `+${account.phone}` : '';
  if (account.name && number) return `${account.name} (${number})`;
  return account.name || number || unnamed;
}

export interface WaAccountOption {
  /** The number; '' for every account. */
  value: string;
  label: string;
  /** People extracted from it; null when nothing was. */
  count: number | null;
}

/**
 * The accounts the extracted data can be limited to: the linked ones, then those logged out since
 * whose people are still here.
 */
export function waAccountOptions(
  accounts: readonly { name?: string | null; phone?: string | null }[],
  facets: readonly { value: string; label: string; count: number }[],
): WaAccountOption[] {
  const counts = new Map(facets.map((facet) => [facet.value, facet.count]));
  const linked = accounts.flatMap((account): WaAccountOption[] =>
    account.phone ? [{ value: account.phone, label: waAccountLabel(account, ''), count: counts.get(account.phone) ?? null }] : [],
  );
  const known = new Set(linked.map((option) => option.value));
  return [...linked, ...facets.filter((facet) => !known.has(facet.value)).map(({ value, label, count }) => ({ value, label, count }))];
}

/** A start that failed is retried only for a session somebody started, and only a few times. */
export const waShouldRetryError = (status: string, armed: boolean, restarts: number): boolean =>
  status === 'ERROR' && armed && restarts < WA_MAX_ERROR_RESTARTS;

/** The engine that can create WhatsApp groups (WhatsApp Web no longer can); a number can be linked on it as well. */
export const WA_GROUPS_ENGINE = 'baileys';

/** True when this stack can link an account on the groups engine (`waEngines`). */
export const waGroupsEngineReady = (engines: readonly { id: string; available: boolean }[] | null | undefined): boolean =>
  engines?.some((engine) => engine.id === WA_GROUPS_ENGINE && engine.available) ?? false;

/** True for an account linked on the groups engine. */
export const waOnGroupsEngine = (account: { engine?: string | null }): boolean => account.engine === WA_GROUPS_ENGINE;
