/**
 * What the Tech portal needs from a voice carrier to manage its applications
 * and numbers, so a second carrier is one more adapter, not a second portal.
 *
 * There is deliberately no delete: Duncit never removes a carrier's
 * application or number. Each call answers a result, never throws, so the
 * portal can show the carrier's own reason for a refusal.
 */

export type HttpMethod = 'POST' | 'GET';

export interface RemoteHook {
  url: string;
  method: HttpMethod;
}

/** One application as the carrier holds it. */
export interface RemoteApp {
  id: string;
  name: string;
  answer: RemoteHook;
  hangup: RemoteHook;
  fallback: RemoteHook;
  publicUri: boolean;
  defaultEndpointApp: boolean;
}

/** What Duncit sends when it creates or updates an application. */
export type RemoteAppInput = Omit<RemoteApp, 'id'>;

/** One phone number on the account and the application it answers with. */
export interface RemoteNumber {
  number: string;
  appId: string | null;
}

export type ProviderResult<T> = { ok: true; value: T } | { ok: false; message: string };

export interface TelephonyProvider {
  listApps(): Promise<ProviderResult<RemoteApp[]>>;
  getApp(id: string): Promise<ProviderResult<RemoteApp>>;
  /** Creates the application when `id` is null, else updates that one. */
  upsertApp(id: string | null, input: RemoteAppInput): Promise<ProviderResult<RemoteApp>>;
  listNumbers(): Promise<ProviderResult<RemoteNumber[]>>;
  attachNumber(number: string, appId: string): Promise<ProviderResult<true>>;
  detachNumber(number: string): Promise<ProviderResult<true>>;
}
