import {
  campaignEndpoint,
  campaignErrorReason,
  campaignPayload,
  campaignSucceeded,
} from '@modules/platform/aisensy/aisensy.gateway';
import { describeFetchError } from '@modules/platform/aisensy/aisensy.transport';
import { missingBotScopes } from '@modules/platform/slack/slack.gateway';
import {
  discardEdit,
  openEdit,
  playAccessToken,
  type PlayServiceAccount,
} from '@modules/platform/appBuild/googlePlay.gateway';
import { ascToken, assertCertificateAccess, findApp } from '@modules/platform/appBuild/appStoreConnect.gateway';
import { probeDriveAccount } from '@modules/ai/reel/reel.drive';
import { probeGoogleAnalytics } from '@modules/platform/googleAnalytics/googleAnalytics.gateway';
import { probePlayReportsBucket } from '@modules/platform/analytics/appInsights/googlePlay.probe';
import { parseServiceAccount } from '@utils/googleServiceAccount';
import { trimTrailingSlash } from '@utils/url';
import { msg91WidgetAnalytics } from '@modules/platform/msg91/msg91.gateway';
import { APPLE_TOKEN_URL, appleClientSecret } from '@modules/access/auth/auth.apple';
import { truecallerOAuthUrls } from '@modules/access/auth-truecaller/truecaller.config';
import { sonarGet } from '@utils/sonarqube';
import { scalarText } from '@modules/commerce/store/store.shared';
import { godaddyConfigOf, godaddyDomain, godaddyRecords } from '@modules/platform/dns/godaddy.gateway';
import {
  cloudflareConfigOf,
  cloudflareRecords,
  cloudflareVerifyToken,
  cloudflareZone,
} from '@modules/platform/cloudflare/cloudflare.gateway';
import { probeSocialApp } from '@modules/crm/marketing/social/social.probe';
import { googleOAuthConnection } from './googleOAuth.probe';
import { vobizConnection } from '@modules/crm/call/vobiz/vobiz.probe';
import { signozConnection } from '@modules/platform/signoz/signoz.client';
import {
  resolveShiprocketBase,
  resolveShiprocketLogin,
  SANDBOX_GATEWAY_DENIED,
  SANDBOX_GATEWAY_DENIED_STATUS,
} from '@modules/commerce/shiprocket/shiprocket.endpoint';

/**
 * "Does this credential actually work?" for the providers where the answer
 * cannot be read off the value.
 *
 * A key that is present, well-formed and the right length still fails at the
 * vendor — wrong account, wrong environment, revoked, or missing a scope. Each
 * check here makes ONE authenticated call to the vendor and reports what came
 * back, so a misconfiguration is found in the Tech portal rather than in the
 * first user-facing feature that needs it.
 *
 * Deliberately PURE: it reads a config through {@link EnvConfigReader}, touches
 * no database and imports nothing from `envEntry.service`, which is what lets
 * the service's `ENV_PROBES` map point straight at these functions instead of
 * keeping a second, quietly diverging copy of each vendor's call (rule 34).
 * The DB-aware half — loading the entry, resolving a destination, stamping the
 * outcome — lives in `envEntry.tests.ts`.
 *
 * Two rules hold for every check:
 *  - NEVER put a credential in `message` or `details`. Both are shown in the
 *    portal and written to the entry's test history.
 *  - ALWAYS bound the call. A vendor that accepts the connection and never
 *    answers would otherwise hold a GraphQL request open until the proxy gives
 *    up, which is indistinguishable from a broken server.
 */

/** No vendor gets longer than this to answer a credential check. */
const TIMEOUT_MS = 12_000;

/** A caught value as the sentence a person reads: an Error's message, or whatever was thrown, as text. */
const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** One config value as a string. An entry field is only ever a scalar. */
export type EnvConfigReader = (key: string) => string;

export interface EnvConnectionResult {
  ok: boolean;
  /** The headline an operator reads first. Never contains a credential. */
  message: string;
  /**
   * Everything else worth knowing — granted scopes, live-vs-test mode, token
   * lifetime. Separate from `message` so the UI can list it without turning the
   * headline into a paragraph. Never contains a credential.
   */
  details: string[];
}

/** Options a caller may supply; today only AiSensy needs one. */
export interface EnvConnectionOptions {
  /**
   * Where AiSensy should send the test WhatsApp message — country code +
   * number, digits only. AiSensy's campaign API is the only call its key can
   * make, so proving the key means actually sending.
   */
  to?: string;
}

interface HttpAnswer {
  status: number;
  ok: boolean;
  data: Record<string, any>;
  /** Null-safe response header read — a stubbed fetch may carry no headers. */
  header: (name: string) => string | null;
}

/** One JSON call, abandoned if the vendor never answers. */
async function fetchJson(url: string, init: RequestInit): Promise<HttpAnswer> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    // A gateway error page is HTML, not JSON; the status still has to survive.
    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    const headers: { get?: (name: string) => string | null } | undefined = res.headers;
    return { status: res.status, ok: res.ok, data, header: (name) => headers?.get?.(name) ?? null };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Expiry (ms) claimed by a JWT, 0 when it carries none, null when it isn't a
 * decodable JWT. Catches a key that expired weeks ago before its first send
 * fails, and turns a ShipRocket login into "valid until <date>".
 */
function jwtExpiryMs(token: string): number | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64').toString('utf8'));
    return typeof claims?.exp === 'number' ? claims.exp * 1000 : 0;
  } catch {
    return null;
  }
}

/** "Token valid until <date>" when the token says so, else what it does say. */
function tokenLifetime(token: string): string {
  const expiry = jwtExpiryMs(token);
  if (expiry === null) return 'Token issued (opaque — it carries no readable expiry)';
  if (expiry === 0) return 'Token issued with no expiry claim';
  return `Token valid until ${new Date(expiry).toUTCString()}`;
}

// --- Slack ------------------------------------------------------------------

const SLACK_REINSTALL_HINT =
  'Add the scope at api.slack.com/apps -> your app -> OAuth & Permissions -> Bot Token Scopes, then reinstall the app to the workspace and paste the new token here.';

/**
 * `auth.test` — the cheapest call that proves a bot token, and the only one
 * that needs no scope at all.
 *
 * Slack answers HTTP 200 for everything, so the body's `ok` flag decides. A
 * valid token with too few scopes still fails every real call with
 * `missing_scope`, so the granted scopes are checked here rather than at the
 * first screen that breaks. Slack reports them in a response header; when that
 * header is absent we cannot judge and do not guess.
 */
export async function slackConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  if (!str('bot_token')) return { ok: false, message: 'Bot token is required', details: [] };

  const res = await fetchJson('https://slack.com/api/auth.test', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${str('bot_token')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });
  if (!res.data.ok) {
    const reason = res.data.error ? `: ${res.data.error}` : '';
    return { ok: false, message: `Slack rejected the token${reason}`, details: [] };
  }

  const team = String(res.data.team ?? '');
  const details: string[] = [];
  if (res.data.user) details.push(`Authenticated as ${String(res.data.user)}`);

  const granted = res.header('x-oauth-scopes');
  if (granted === null) {
    details.push('Slack did not report the token scopes — channel listing may still fail.');
    return { ok: true, message: `Slack workspace "${team}" connected`, details };
  }

  const missing = missingBotScopes(granted);
  if (missing.length > 0) {
    details.push(SLACK_REINSTALL_HINT);
    return {
      ok: false,
      message: `Slack token is valid but the bot is missing the scope ${missing.join(', ')}`,
      details,
    };
  }
  details.push('All scopes needed for listing channels and posting are granted.');
  return { ok: true, message: `Slack workspace "${team}" connected`, details };
}

// --- ShipRocket -------------------------------------------------------------

/** A refused login, with ShipRocket's own reason when it gave one. */
function shiprocketRejected(status: number, message: unknown): EnvConnectionResult {
  const text = scalarText(message);
  const reason = text ? `: ${text}` : '';
  // ShipRocket answers 403 for a wrong password, a blocked user and a login
  // that is not an API user — all three look the same from here.
  const hint =
    status === 403
      ? ['Use an API user (ShipRocket → Settings → API), not the account login, and check its password. Repeated failures lock the user for a while.']
      : [];
  return {
    ok: false,
    message: `ShipRocket rejected the credentials (HTTP ${status})${reason}`,
    details: hint,
  };
}

/** Which account the test answered for — the first lines of a passing check. */
function shiprocketModeDetails(sandbox: boolean, ownSandboxUser: boolean): string[] {
  if (!sandbox) return ['PRODUCTION mode — real shipments, billed to this ShipRocket wallet.'];
  return [
    'SANDBOX mode — orders booked with this account are test orders; no courier collects them.',
    ownSandboxUser
      ? 'Signed in with the sandbox API user; the production email and password are kept and not used.'
      : 'No sandbox API user is saved, so the production email and password were sent to the sandbox.',
  ];
}

/**
 * ShipRocket has no credential endpoint other than login, so login IS the test.
 * The token it hands back is short-lived, so its remaining life is reported —
 * "the password works" and "the integration will keep working" are different
 * answers.
 */
export async function shiprocketConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  // Sandbox mode is checked against the sandbox, never the live API, and with
  // the sandbox user when one is saved: the test must answer for the account
  // the shipments will actually be booked on.
  const login = resolveShiprocketLogin({
    email: str('email'),
    password: str('password'),
    sandbox: str('sandbox'),
    sandbox_email: str('sandbox_email'),
    sandbox_password: str('sandbox_password'),
  });
  const { sandbox } = login;
  if (!login.email || !login.password) {
    const which = sandbox ? 'Sandbox mode is on: the sandbox email and password' : 'Account email and password';
    return { ok: false, message: `${which} are required`, details: [] };
  }
  const base = resolveShiprocketBase(sandbox, str('sandbox_api_url'));
  if (!base.ok) return { ok: false, message: base.message, details: [] };
  const res = await fetchJson(`${base.url}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: login.email, password: login.password }),
  });
  // The sandbox gateway turning the network away is not a credential problem.
  if (sandbox && res.status === SANDBOX_GATEWAY_DENIED_STATUS) {
    return { ok: false, message: SANDBOX_GATEWAY_DENIED, details: [] };
  }
  const token = typeof res.data.token === 'string' ? res.data.token : '';
  if (!res.ok || !token) return shiprocketRejected(res.status, res.data.message);
  const details = [...shiprocketModeDetails(sandbox, login.ownSandboxUser), tokenLifetime(token)];
  if (res.data.company_id) details.push(`ShipRocket company id ${String(res.data.company_id)}`);
  const pickup = str('pickup_location');
  details.push(
    pickup
      ? `Default pickup location "${pickup}" — it must match a pickup address in ShipRocket.`
      : 'No default pickup location set — shipments cannot be booked without one.'
  );
  return {
    ok: true,
    message: sandbox
      ? 'ShipRocket sandbox accepted the credentials and issued a token'
      : 'ShipRocket accepted the credentials and issued a token',
    details,
  };
}

// --- Razorpay ---------------------------------------------------------------

/**
 * A read-only, one-row payments listing: the smallest authenticated GET
 * Razorpay offers. Nothing is created and nothing is charged — an order would
 * leave a real record behind for what is only a credential check.
 */
export async function razorpayConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  if (!str('key_id') || !str('key_secret')) {
    return { ok: false, message: 'Key ID and key secret are required', details: [] };
  }
  const auth = Buffer.from(`${str('key_id')}:${str('key_secret')}`).toString('base64');
  const res = await fetchJson('https://api.razorpay.com/v1/payments?count=1', {
    method: 'GET',
    headers: { Authorization: `Basic ${auth}` },
  });
  if (!res.ok) {
    const reason = res.data.error?.description ? `: ${String(res.data.error.description)}` : '';
    return {
      ok: false,
      message: `Razorpay rejected the key id or secret (HTTP ${res.status})${reason}`,
      details: [],
    };
  }
  // The key id is public and carries the environment in its prefix, which is
  // the mistake worth catching: test keys in production take payments nobody
  // is ever charged for.
  const live = str('key_id').startsWith('rzp_live');
  const details = [live ? 'LIVE mode — real money' : 'Test mode — no real money moves'];
  details.push(
    str('webhook_secret')
      ? 'Webhook secret set — inbound Razorpay webhooks are verified.'
      : 'No webhook secret — inbound Razorpay webhooks cannot be verified.'
  );
  return { ok: true, message: 'Razorpay accepted the key id and secret', details };
}

// --- AiSensy ----------------------------------------------------------------

const AISENSY_TEST_USER = 'Duncit Tech';

/** What can be judged without spending a WhatsApp message. */
function aisensyOffline(str: EnvConfigReader): EnvConnectionResult | null {
  if (!str('api_key')) return { ok: false, message: 'Campaign API key is required', details: [] };
  const expiry = jwtExpiryMs(str('api_key'));
  if (expiry && expiry < Date.now()) {
    return {
      ok: false,
      message: `Campaign API key expired on ${new Date(expiry).toDateString()} — issue a new one in AiSensy`,
      details: [],
    };
  }
  return null;
}

/** The Project API is a second, optional credential that only READS. */
function aisensyProjectNote(str: EnvConfigReader): string {
  return str('project_id') && str('project_api_key')
    ? 'Project API configured — campaign and template details can be read back.'
    : 'Project API not configured — campaign and template details cannot be read back.';
}

/**
 * AiSensy's campaign API is the only call its key can make, and that call
 * SENDS. So there are two honest answers, and which one you get depends on
 * whether a destination was supplied:
 *
 *  - no destination — the key is present and unexpired, which is everything
 *    that can be known for free. This is what the generic entries-table probe
 *    gets, so listing entries never spends WhatsApp messages.
 *  - a destination — a real template message goes out, which is the only proof
 *    the key, the campaign name and the template all line up.
 */
export async function aisensyConnection(
  str: EnvConfigReader,
  to?: string
): Promise<EnvConnectionResult> {
  const blocked = aisensyOffline(str);
  if (blocked) return blocked;

  const destination = (to ?? '').replaceAll(/\D/g, '');
  if (!destination) {
    return {
      ok: true,
      message: 'Campaign API key is set and unexpired — send a test message to verify delivery',
      details: [aisensyProjectNote(str)],
    };
  }

  const campaign = str('campaign_name');
  if (!campaign) {
    return {
      ok: false,
      message: 'Default Campaign Name is required before a test message can be sent',
      details: [aisensyProjectNote(str)],
    };
  }

  const details = [`Campaign "${campaign}" -> ${destination}`, aisensyProjectNote(str)];
  const res = await fetchJson(campaignEndpoint(str('base_url')), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      campaignPayload(
        {
          campaign_name: campaign,
          destination,
          user_name: AISENSY_TEST_USER,
          template_params: [],
        },
        str('api_key')
      )
    ),
  });
  if (!res.ok || !campaignSucceeded(res.data)) {
    return {
      ok: false,
      message: `AiSensy rejected the test message: ${campaignErrorReason(res.data, res.status)}`,
      details,
    };
  }
  const messageId = String(res.data.submitted_message_id ?? '');
  if (messageId) details.push(`AiSensy message id ${messageId}`);
  return {
    ok: true,
    message: `AiSensy accepted a WhatsApp test message for ${destination}`,
    details,
  };
}

// --- GitHub -----------------------------------------------------------------

/**
 * Proves the token can SEE the repository, which is the half that can actually
 * be proven. Whether it may start a workflow cannot be — see the note below on
 * why the permissions GitHub reports here are the wrong ones to judge that by.
 */
export async function githubConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const owner = str('owner');
  const repo = str('repo');
  const slug = `${owner}/${repo}`;
  if (!str('token') || !owner || !repo) {
    return { ok: false, message: 'Access token, owner and repository name are all required', details: [] };
  }

  const res = await fetchJson(`https://api.github.com/repos/${slug}`, {
    headers: {
      Authorization: `Bearer ${str('token')}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!res.ok) {
    // 404 is what GitHub answers for "exists but your token cannot see it", so
    // it must not be reported as a typo in the repository name.
    const reason = res.status === 404 ? 'no such repository, or the token cannot see it' : String(res.data.message ?? '');
    return { ok: false, message: `GitHub rejected the request (HTTP ${res.status}): ${reason}`, details: [] };
  }

  const details: string[] = [];
  const remaining = res.header('x-ratelimit-remaining');
  if (remaining !== null) details.push(`${remaining} API requests left in the current rate-limit window.`);

  // `permissions.push` is CONTENTS write, not Actions write, and the two come
  // apart on exactly the token this category recommends: a fine-grained PAT
  // with Actions: Read and write and Metadata: Read reports push=false and
  // dispatches builds perfectly well. There is no read-only probe for Actions
  // write — the only honest one would be starting a real build — so reaching
  // the repository is the pass mark, and the ambiguity is stated rather than
  // guessed at in either direction.
  if (res.data.permissions?.push === true) {
    details.push('The token can write to this repository, so it can start builds.');
  } else {
    details.push(
      'Could not confirm write access from here — GitHub only reports Contents permission on this call, not Actions. If Create build is refused, give the token Actions: Read and write (classic: the repo and workflow scopes).'
    );
  }
  return { ok: true, message: `Connected to ${String(res.data.full_name ?? slug)}`, details };
}

// --- Google Drive -----------------------------------------------------------

/**
 * Sign in as the service account and ask Drive who it is. Reads nothing from
 * anyone's Drive: which folders the account can open is decided by sharing,
 * folder by folder, and is checked where a folder is pasted — in Reel Studio.
 */
export async function googleDriveConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  if (!str('service_account_json')) {
    return { ok: false, message: 'The service account key is required', details: [] };
  }
  try {
    const email = await probeDriveAccount(str('service_account_json'));
    return {
      ok: true,
      message: `Connected to Google Drive as ${email}`,
      details: [
        `Share each footage folder with ${email} as Viewer, or set it to "Anyone with the link".`,
        'Read-only: Reel Studio never writes to, moves or deletes anything in Drive.',
      ],
    };
  } catch (err) {
    return {
      ok: false,
      message: errText(err),
      details: ['If Google answered 403, enable the Google Drive API on the Cloud project the service account belongs to.'],
    };
  }
}

// --- Google Analytics --------------------------------------------------------

/**
 * Sign in as the service account, list the website streams it can read and ask
 * the first one a number — which proves the key, both Google APIs and the
 * Viewer access in one go. Nothing in Google Analytics is changed.
 */
export async function googleAnalyticsConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  if (!str('service_account_json')) {
    return { ok: false, message: 'The service account key is required', details: [] };
  }
  try {
    const { email, streams } = await probeGoogleAnalytics(str('service_account_json'));
    if (streams.length === 0) {
      return {
        ok: false,
        message: `Signed in as ${email}, but it can read no Google Analytics website`,
        details: [`In Google Analytics > Admin > Property access management, add ${email} as a Viewer on each property.`],
      };
    }
    return {
      ok: true,
      message: `Connected to Google Analytics as ${email}`,
      details: streams.map((stream) => `${stream.propertyName}: ${stream.measurementId}`),
    };
  } catch (err) {
    return {
      ok: false,
      message: errText(err),
      details: [
        'If Google answered 403, enable the Google Analytics Admin API and the Google Analytics Data API on the Cloud project the service account belongs to.',
      ],
    };
  }
}

// --- Google Play ------------------------------------------------------------

/**
 * Sign in as the service account, then open (and at once discard) a release
 * edit on the app. Opening an edit is the cheapest call that fails for the
 * mistake people actually make: a key that is perfectly valid for a service
 * account nobody has invited on the app in Play Console. Nothing is changed —
 * an edit does nothing until it is committed, and this one never is.
 */
export async function googlePlayConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const packageName = str('package_name');
  if (!str('service_account_json') || !packageName) {
    return { ok: false, message: 'Service account key and package name are both required', details: [] };
  }
  let account: PlayServiceAccount;
  try {
    account = parseServiceAccount(str('service_account_json'));
  } catch (err) {
    return { ok: false, message: errText(err), details: [] };
  }
  try {
    const token = await playAccessToken(account);
    const editId = await openEdit(token, packageName);
    await discardEdit(token, packageName, editId);
  } catch (err) {
    return {
      ok: false,
      message: errText(err),
      details: [
        `Signed in as ${account.client_email}. If Google answered 403 or 404, invite that address on the app in Play Console → Users and permissions, with release rights.`,
      ],
    };
  }
  const details = [
    `Signed in as ${account.client_email}.`,
    'The account can open a release edit on this app, which is what pushing a build needs.',
  ];
  const bucket = await probePlayReportsBucket(account, str('reports_bucket'));
  if (bucket) details.push(bucket.detail);
  if (bucket && !bucket.ok) return { ok: false, message: 'Releases work, but the App Insights reports bucket cannot be read', details };
  return { ok: true, message: `Connected to ${packageName}`, details };
}

// --- MSG91 ------------------------------------------------------------------

/**
 * Read today's widget analytics with this auth key — the one MSG91 call that
 * proves the key and sends nothing. The widget id can only be proven by a real
 * send, which is the Send OTP step of the test drawer, so this says so rather
 * than implying it was checked.
 */
export async function msg91Connection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const creds = { widget_id: str('widget_id'), auth_key: str('auth_key') };
  if (!creds.widget_id || !creds.auth_key) {
    return { ok: false, message: 'Widget ID and auth key are both required', details: [] };
  }
  // UTC is never ahead of MSG91's own (IST) calendar, and MSG91 refuses a
  // future end date.
  const today = new Date().toISOString().slice(0, 10);
  try {
    const { total } = await msg91WidgetAnalytics(creds, { startDate: today, endDate: today });
    return {
      ok: true,
      message: 'MSG91 accepted this auth key',
      details: [
        `Widget requests today: ${total?.total ?? 0} (verified: ${total?.verified ?? 0})`,
        'The widget ID is only proven by a real send — use Send OTP below.',
      ],
    };
  } catch (err) {
    return { ok: false, message: errText(err), details: [] };
  }
}

// --- Sign in with Apple -------------------------------------------------------

/** A code Apple never issued. The token endpoint judges the client before the code. */
const APPLE_PROBE_CODE = 'duncit-connection-check';

/**
 * Ask Apple's token endpoint to redeem a code it never issued, with a client
 * secret signed by this entry's key. Apple authenticates the CLIENT first, so
 * `invalid_grant` means the Team ID, Key ID, private key and Services ID all
 * belong together and only the (deliberately bogus) code was refused, while
 * `invalid_client` means one of them does not. Nobody is signed in and nothing
 * is created.
 */
export async function appleSignInConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const creds = {
    teamId: str('team_id').trim(),
    keyId: str('key_id').trim(),
    clientId: str('services_id').trim(),
    privateKey: str('private_key'),
  };
  if (!creds.teamId || !creds.keyId || !creds.clientId || !creds.privateKey) {
    return {
      ok: false,
      message: 'Team ID, Services ID, Key ID and private key are all required',
      details: [],
    };
  }
  let clientSecret: string;
  try {
    clientSecret = appleClientSecret(creds);
  } catch {
    return {
      ok: false,
      message: 'This private key cannot sign. Paste the whole .p8 file, BEGIN and END lines included',
      details: [],
    };
  }
  const res = await fetchJson(APPLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code: APPLE_PROBE_CODE,
    }).toString(),
  });
  const error = typeof res.data.error === 'string' ? res.data.error : '';
  if (error === 'invalid_grant') {
    return {
      ok: true,
      message: `Apple accepted this key for ${creds.clientId}`,
      details: [
        'The Team ID, Key ID, private key and Services ID belong together.',
        'The App ID is only proven by signing in on the iOS app, and the Return URLs by signing in on mWeb and Android.',
      ],
    };
  }
  if (error === 'invalid_client') {
    return {
      ok: false,
      message: 'Apple rejected this client',
      details: [
        'The Team ID, Key ID, private key and Services ID must all come from the same Apple Developer account, and the key must have Sign in with Apple enabled for the App ID the Services ID is grouped with.',
      ],
    };
  }
  const answer = error || `HTTP ${res.status}`;
  return { ok: false, message: `Apple answered ${answer}`, details: [] };
}

// --- Truecaller ---------------------------------------------------------------

const TRUECALLER_PROBE_CODE = 'duncit-connection-check';

/**
 * Ask Truecaller's OAuth token endpoint to redeem a code it never issued, as
 * this entry's Android client. A client it does not know is refused as the
 * client (`invalid_client` / `unauthorized_client`); a known one gets as far
 * as the bogus code. The app key and app link are only provable by signing in
 * on iOS and mobile web, so they are checked for presence alone.
 */
export async function truecallerConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const clientId = str('android_client_id').trim();
  const appKey = str('app_key').trim();
  if (!clientId && !appKey) {
    return { ok: false, message: 'Add the Android Client ID, the App Key, or both', details: [] };
  }
  const notes = [
    appKey ? 'App Key is set — iOS and mobile web are proven by signing in there.' : 'No App Key: iOS and mobile web show no Truecaller button.',
  ];
  if (!clientId) return { ok: true, message: 'No Android Client ID: the Android app shows no Truecaller button', details: notes };
  const { token } = truecallerOAuthUrls(str('region').trim().toLowerCase() === 'eu' ? 'eu' : 'noneu');
  const res = await fetchJson(token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      code: TRUECALLER_PROBE_CODE,
      code_verifier: TRUECALLER_PROBE_CODE,
    }).toString(),
  });
  const error = typeof res.data.error === 'string' ? res.data.error : '';
  if (error === 'invalid_client' || error === 'unauthorized_client') {
    return {
      ok: false,
      message: 'Truecaller does not recognise this Android Client ID',
      details: ['Copy it again from the Truecaller SDK console, and check the Region matches where the app was registered.'],
    };
  }
  if (res.ok || error) {
    return { ok: true, message: `Truecaller answered for client ${clientId}`, details: [`Token endpoint said: ${error || 'ok'}`, ...notes] };
  }
  return { ok: false, message: `Truecaller answered HTTP ${res.status}`, details: notes };
}

// --- App Store Connect --------------------------------------------------------

/**
 * Sign in with the API key, look the app up by its bundle ID, then list one
 * certificate. The first call proves the Issuer ID, Key ID and .p8 belong
 * together; the second fails for the mistake people actually make — a key
 * made without the Admin role, which may read apps but not create the
 * certificate Generate needs. Nothing is created.
 */
export async function appStoreConnectConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const creds = { issuerId: str('issuer_id').trim(), keyId: str('key_id').trim(), privateKey: str('private_key') };
  const bundleId = str('bundle_id').trim();
  if (!creds.issuerId || !creds.keyId || !creds.privateKey || !bundleId) {
    return { ok: false, message: 'Issuer ID, Key ID, private key and bundle ID are all required', details: [] };
  }
  let token: string;
  try {
    token = ascToken(creds);
  } catch {
    return {
      ok: false,
      message: 'This private key cannot sign. Paste the whole .p8 file, BEGIN and END lines included',
      details: [],
    };
  }
  let app: Awaited<ReturnType<typeof findApp>>;
  try {
    app = await findApp(token, bundleId);
  } catch (err) {
    return {
      ok: false,
      message: errText(err),
      details: ['The Issuer ID, Key ID and .p8 must all be from the same App Store Connect team key.'],
    };
  }
  const appLine = app
    ? `App Store Connect has the app "${app.name}" for ${bundleId}.`
    : `No App Store Connect app uses ${bundleId} yet — create it under Apps → New App before uploading a build.`;
  try {
    await assertCertificateAccess(token);
  } catch (err) {
    return {
      ok: false,
      message: 'This key cannot manage certificates',
      details: [
        appLine,
        errText(err),
        'Generate a new Team Key with Access "Admin" — only Admin may create the signing certificate.',
      ],
    };
  }
  return {
    ok: true,
    message: `Apple accepted this key for ${bundleId}`,
    details: [appLine, 'The key may create certificates and profiles, which Generate signing files needs.'],
  };
}

// --- SonarQube ----------------------------------------------------------------

interface SonarGateStatus {
  projectStatus: { status: string; conditions?: Array<{ status: string }> };
}

/**
 * Reads the project's quality gate — the cheapest call that proves all three
 * values at once: the URL answers, the token is accepted, and it may browse
 * the project the key names. Nothing is written.
 */
export async function sonarqubeConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const cfg = { hostUrl: str('host_url').trim(), token: str('token').trim(), projectKey: str('project_key').trim() };
  if (!cfg.hostUrl || !cfg.token || !cfg.projectKey) {
    return { ok: false, message: 'Server URL, user token and project key are all required', details: [] };
  }
  try {
    const { projectStatus } = await sonarGet<SonarGateStatus>(cfg, '/api/qualitygates/project_status', {
      projectKey: cfg.projectKey,
    });
    const failing = (projectStatus.conditions ?? []).filter((condition) => condition.status === 'ERROR').length;
    return {
      ok: true,
      message: `Connected to ${cfg.projectKey}`,
      details: [`Quality gate: ${projectStatus.status}, ${failing} failing condition(s).`],
    };
  } catch (err) {
    return { ok: false, message: errText(err), details: [] };
  }
}

// --- GoDaddy ------------------------------------------------------------------

/** Where GoDaddy's own nameservers live. Records edited at GoDaddy are only live behind these. */
const GODADDY_NAMESERVER_SUFFIX = '.domaincontrol.com';

/**
 * Reads the domain, then its records — the call DNS Config makes. The first
 * proves the key, the secret and that this account owns the domain; the second
 * that GoDaddy lets the account use its DNS API at all, which it does not for
 * every account. Nothing is written.
 */
export async function godaddyConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const cfg = godaddyConfigOf(str('api_key'), str('api_secret'), str('domain'));
  if (!cfg) return { ok: false, message: 'API key, API secret and domain are all required', details: [] };
  try {
    const domain = await godaddyDomain(cfg);
    const records = await godaddyRecords(cfg);
    const nameServers = domain.nameServers ?? [];
    const details = [`${records.length} DNS records in the zone.`];
    if (nameServers.length > 0) details.push(`Nameservers: ${nameServers.join(', ')}.`);
    if (nameServers.some((ns) => !ns.toLowerCase().endsWith(GODADDY_NAMESERVER_SUFFIX))) {
      details.push('Some nameservers are not GoDaddy\'s, so records edited here may not be what the internet sees.');
    }
    return { ok: true, message: `Connected to ${cfg.domain} (${domain.status})`, details };
  } catch (err) {
    return { ok: false, message: errText(err), details: [] };
  }
}

// --- Cloudflare ---------------------------------------------------------------

/**
 * Verifies the token, then looks the domain up in the account — the calls the
 * Security → Cloudflare page starts with. A zone not added yet is still a
 * working connection: adding it is that page's first button. Nothing is written.
 */
export async function cloudflareConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const cfg = cloudflareConfigOf(str('api_token'), str('account_id'), str('domain'));
  if (!cfg) return { ok: false, message: 'API token, account ID and domain are all required', details: [] };
  try {
    const status = await cloudflareVerifyToken(cfg);
    const zone = await cloudflareZone(cfg);
    if (!zone) {
      return {
        ok: true,
        message: `Token ${status}; ${cfg.domain} is not on Cloudflare yet`,
        details: ['Add the zone from Tech → Security → Cloudflare.'],
      };
    }
    const records = await cloudflareRecords(cfg, zone.id);
    const details = [`${records.length} DNS records in the zone.`];
    if (zone.name_servers?.length) details.push(`Assigned nameservers: ${zone.name_servers.join(', ')}.`);
    return { ok: true, message: `Connected to ${cfg.domain} (${zone.status})`, details };
  } catch (err) {
    return { ok: false, message: errText(err), details: [] };
  }
}

/**
 * Social apps: each network's entry is put in front of its own provider. The
 * probes live with the social module, which owns the providers; this file only
 * dispatches to them, one per category.
 */
export const socialInstagramConnection = probeSocialApp('INSTAGRAM');
export const socialFacebookConnection = probeSocialApp('FACEBOOK');
export const socialThreadsConnection = probeSocialApp('THREADS');
export const socialYouTubeConnection = probeSocialApp('YOUTUBE');
export const socialLinkedInConnection = probeSocialApp('LINKEDIN');
export const socialXConnection = probeSocialApp('X');

/**
 * Anthropic: the models list answers the key without spending a token. A 401
 * is a bad key; anything else 2xx proves it.
 */
/**
 * The speech-to-text container: its address and key are asked for its own
 * description, which reads nothing and starts nothing.
 */
export async function whisperConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const address = str('base_url').trim() || (process.env.WHISPER_INTERNAL_URL ?? '');
  const key = str('internal_api_key').trim() || (process.env.WHISPER_BOOTSTRAP_KEY ?? '');
  if (!address) return { ok: false, message: 'Base URL is required', details: [] };
  if (!key) return { ok: false, message: 'Internal key is required', details: [] };
  try {
    const res = await fetchJson(`${trimTrailingSlash(address)}/v1/info`, { headers: { 'x-internal-key': key } });
    if (res.status === 401) return { ok: false, message: 'The speech service refused the internal key', details: [] };
    if (!res.ok) return { ok: false, message: `The speech service answered HTTP ${res.status}`, details: [] };
    const info = (res.data ?? {}) as { ready?: boolean; reason?: string; active_model?: string };
    const details = [`Active model: ${info.active_model ?? 'unknown'}.`];
    if (!info.ready) return { ok: false, message: `Connected, but not ready: ${info.reason ?? 'unknown'}`, details };
    return { ok: true, message: 'The speech service is ready', details };
  } catch (err) {
    return { ok: false, message: errText(err), details: [] };
  }
}

export async function anthropicConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const key = str('api_key').trim();
  if (!key) return { ok: false, message: 'API key is required', details: [] };
  try {
    const res = await fetchJson('https://api.anthropic.com/v1/models?limit=100', {
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    });
    if (res.status === 401 || res.status === 403) return { ok: false, message: `Anthropic rejected the key (HTTP ${res.status})`, details: [] };
    if (!res.ok) return { ok: false, message: `Anthropic answered HTTP ${res.status}`, details: [] };
    const models: string[] = Array.isArray(res.data?.data) ? res.data.data.map((m: { id?: string }) => m.id ?? '').filter(Boolean) : [];
    const model = str('model').trim();
    const details = models.length > 0 ? [`${models.length} models available.`] : [];
    if (model && models.length > 0 && !models.includes(model)) {
      details.push(`The default model ${model} is not in the list this key can use.`);
    }
    return { ok: true, message: 'Anthropic accepted the key', details };
  } catch (err) {
    return { ok: false, message: errText(err), details: [] };
  }
}

/**
 * Serper: the account read answers the key and the credit left without
 * spending a search — the free allowance is a one-off, so a test must not
 * eat into it.
 */
export async function serperConnection(str: EnvConfigReader): Promise<EnvConnectionResult> {
  const key = str('api_key').trim();
  if (!key) return { ok: false, message: 'API key is required', details: [] };
  try {
    const res = await fetchJson('https://google.serper.dev/account', { headers: { 'X-API-KEY': key } });
    if (res.status === 401 || res.status === 403) return { ok: false, message: `Serper rejected the key (HTTP ${res.status})`, details: [] };
    if (!res.ok) return { ok: false, message: `Serper answered HTTP ${res.status}`, details: [] };
    const balance = typeof res.data.balance === 'number' ? res.data.balance : null;
    return { ok: true, message: 'Serper accepted the key', details: balance === null ? [] : [`${balance} search credits left.`] };
  } catch (err) {
    return { ok: false, message: errText(err), details: [] };
  }
}

// --- Dispatch ---------------------------------------------------------------

/**
 * The categories a "Test connection" button is offered for. Anything else is
 * either already covered by an interactive test (send an email, place a call,
 * upload a file) or has no credential a request can prove.
 */
const CONNECTION_CHECKS = {
  SLACK: slackConnection,
  SHIPROCKET: shiprocketConnection,
  RAZORPAY: razorpayConnection,
  AISENSY: aisensyConnection,
  GITHUB: githubConnection,
  GOOGLE_PLAY: googlePlayConnection,
  GOOGLE_DRIVE: googleDriveConnection,
  GOOGLE_ANALYTICS: googleAnalyticsConnection,
  MSG91: msg91Connection,
  APPLE_SIGNIN: appleSignInConnection,
  APP_STORE_CONNECT: appStoreConnectConnection,
  SONARQUBE: sonarqubeConnection,
  GODADDY: godaddyConnection,
  CLOUDFLARE: cloudflareConnection,
  SOCIAL_INSTAGRAM: socialInstagramConnection,
  SOCIAL_FACEBOOK: socialFacebookConnection,
  SOCIAL_THREADS: socialThreadsConnection,
  SOCIAL_YOUTUBE: socialYouTubeConnection,
  SOCIAL_LINKEDIN: socialLinkedInConnection,
  SOCIAL_X: socialXConnection,
  TRUECALLER: truecallerConnection,
  GOOGLE_OAUTH: googleOAuthConnection,
  SERPER: serperConnection,
  ANTHROPIC: anthropicConnection,
  WHISPER: whisperConnection,
  VOBIZ: vobizConnection,
  SIGNOZ: signozConnection,
} as const;

export type ConnectionTestable = keyof typeof CONNECTION_CHECKS;

export const isConnectionTestable = (category: string): category is ConnectionTestable =>
  category in CONNECTION_CHECKS;

/** The one thing that can go wrong the same way for every vendor. */
function transportFailure(category: string, error: any): EnvConnectionResult {
  if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
    return { ok: false, message: `${category} did not answer within ${TIMEOUT_MS / 1000}s`, details: [] };
  }
  // Not error.message: Node reports every connection-level failure as the same
  // `fetch failed` and hides the real one on `cause`. This row lands in the
  // WhatsApp log beside the automatic sends, which already name it.
  const reason = describeFetchError(error);
  return { ok: false, message: `Connection failed: ${reason}`, details: [] };
}

/**
 * Run one category's credential check. A vendor that rejects, times out or
 * throws is a RESULT (`ok: false`), never an exception — a failed test is the
 * answer the operator asked for.
 */
export async function runEnvConnectionCheck(
  category: ConnectionTestable,
  str: EnvConfigReader,
  options: EnvConnectionOptions = {}
): Promise<EnvConnectionResult> {
  try {
    if (category === 'AISENSY') return await aisensyConnection(str, options.to);
    return await CONNECTION_CHECKS[category](str);
  } catch (error: any) {
    return transportFailure(category, error);
  }
}
