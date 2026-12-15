import { absoluteUrl, purposeDef, type TelephonyPurpose } from './purposes';
import type { HttpMethod, RemoteApp, RemoteAppInput } from './telephony.provider';
import type { ServerEnv } from './hostGuard';

/**
 * How one stored application reads in the Tech portal: every URL worked out
 * from the purpose registry and this server's base (or the Override typed for
 * it), and how it differs from what the carrier holds.
 */

export const HOOKS = ['answer', 'hangup', 'fallback'] as const;
export type HookName = (typeof HOOKS)[number];

export interface StoredHook {
  method?: string | null;
  override_url?: string | null;
}

/** The fields of a stored application this module reads (a lean TelephonyApp document). */
export interface StoredApp {
  _id: unknown;
  purpose: TelephonyPurpose;
  name: string;
  remote_app_id?: string | null;
  answer?: StoredHook | null;
  hangup?: StoredHook | null;
  fallback?: StoredHook | null;
  public_uri?: boolean | null;
  default_endpoint_app?: boolean | null;
  attached_numbers?: string[] | null;
  recording?: { enabled?: boolean | null } | null;
  stream?: { enabled?: boolean | null } | null;
  ai_prompt_id?: string | null;
  sync?: { status?: string | null; last_synced_at?: Date | null; last_synced_by?: string | null; remote_snapshot?: unknown; message?: string | null } | null;
}

export interface HookView {
  path: string | null;
  method: HttpMethod;
  override_url: string;
  /** What Vobiz is (or will be) given: the Override, else the computed URL, else ''. */
  url: string;
}

export interface FieldChange {
  field: string;
  local: string;
  remote: string;
}

const methodOf = (value: unknown): HttpMethod => (value === 'GET' ? 'GET' : 'POST');

export function hookView(app: Pick<StoredApp, 'purpose' | HookName>, hook: HookName, baseUrl: string): HookView {
  const stored = app[hook];
  const path = purposeDef(app.purpose).paths?.[hook] ?? null;
  const override = (stored?.override_url ?? '').trim();
  return { path, method: methodOf(stored?.method), override_url: override, url: override || (path ? absoluteUrl(baseUrl, path) : '') };
}

/** The application exactly as Duncit would hand it to the carrier. */
export function desiredRemote(app: StoredApp, baseUrl: string): RemoteAppInput {
  const hook = (name: HookName) => {
    const view = hookView(app, name, baseUrl);
    return { url: view.url, method: view.method };
  };
  return {
    name: app.name,
    answer: hook('answer'),
    hangup: hook('hangup'),
    fallback: hook('fallback'),
    publicUri: app.public_uri === true,
    defaultEndpointApp: app.default_endpoint_app === true,
  };
}

/** Every field where Duncit's application and the carrier's differ (all of them when the carrier has none). */
export function diffApps(local: RemoteAppInput, remote: RemoteApp | null): FieldChange[] {
  const pairs: [string, string, string | undefined][] = [
    ['name', local.name, remote?.name],
    ...HOOKS.flatMap((hook): [string, string, string | undefined][] => [
      [`${hook}_url`, local[hook].url, remote?.[hook].url],
      [`${hook}_method`, local[hook].method, remote?.[hook].method],
    ]),
    ['public_uri', String(local.publicUri), remote ? String(remote.publicUri) : undefined],
    ['default_endpoint_app', String(local.defaultEndpointApp), remote ? String(remote.defaultEndpointApp) : undefined],
  ];
  return pairs.filter(([, a, b]) => a !== (b ?? '')).map(([field, a, b]) => ({ field, local: a, remote: b ?? '' }));
}

/** The name a new application gets: `duncit-<env>-<purpose>`, valid for Vobiz's app_name. */
export const defaultAppName = (env: ServerEnv, purpose: TelephonyPurpose): string => `duncit-${env}-${purpose}`;

/** The purpose an application's answer URL serves, when it is one of this server's inbound routes. */
export function purposeFromUrl(url: string): TelephonyPurpose | null {
  const match = /\/vobiz\/inbound\/([a-z_]+)\/answer\/?$/.exec(url);
  const purpose = match?.[1];
  return purpose === 'crm_calls' || purpose === 'ai_calls' || purpose === 'inbound_support' ? purpose : null;
}

export function appRow(app: StoredApp, baseUrl: string) {
  const def = purposeDef(app.purpose);
  const snapshot = (app.sync?.remote_snapshot ?? null) as RemoteApp | null;
  return {
    id: app._id ? String(app._id) : null,
    purpose: app.purpose,
    label: def.label,
    description: def.description,
    streams: def.streams,
    name: app.name,
    remote_app_id: app.remote_app_id ?? null,
    answer: hookView(app, 'answer', baseUrl),
    hangup: hookView(app, 'hangup', baseUrl),
    fallback: hookView(app, 'fallback', baseUrl),
    public_uri: app.public_uri === true,
    default_endpoint_app: app.default_endpoint_app === true,
    attached_numbers: app.attached_numbers ?? [],
    recording_enabled: app.recording?.enabled !== false,
    stream_enabled: def.streams && app.stream?.enabled === true,
    ai_prompt_id: app.ai_prompt_id ?? '',
    sync_status: app.sync?.status ?? 'never_synced',
    last_synced_at: app.sync?.last_synced_at ? new Date(app.sync.last_synced_at).toISOString() : null,
    last_synced_by: app.sync?.last_synced_by ?? null,
    sync_message: app.sync?.message ?? '',
    changes: diffApps(desiredRemote(app, baseUrl), snapshot),
  };
}

export type TelephonyAppRow = ReturnType<typeof appRow>;
