import { TelephonyAppModel } from '../telephony/telephonyApp.model';
import { accountPath, text, vobizError, vobizRequest } from './vobiz.client';
import { vobizAuth } from './vobiz.config';

/**
 * Short-lived Vobiz access tokens for in-app calling. The CRM web and app sign
 * in to Vobiz's SIP server with one of these instead of a SIP password, so no
 * long-lived calling secret is stored or handed to a client. A token:
 *   - names the CRM user as `sub`, so Vobiz registers the client as
 *     `<user id>_<auth id>` and the answer URL knows who placed a call;
 *   - may only place calls (`outgoing_allow`), never receive them;
 *   - sends those calls to this environment's CRM calls application (`app`).
 * Vobiz needs the lifetime between 3 minutes and 24 hours; `nbf` sits a minute
 * in the past so a client whose clock runs slightly behind is not refused.
 */

export const VOIP_TOKEN_TTL_SECONDS = 4 * 3600;
const NBF_SKEW_SECONDS = 60;

/** This environment's pushed CRM calls application on Vobiz, or null when it has none yet. */
export async function crmCallsAppId(): Promise<string | null> {
  const app = await TelephonyAppModel.findOne({ provider: 'VOBIZ', purpose: 'crm_calls', remote_app_id: { $nin: [null, ''] } })
    .sort({ updated_at: -1 })
    .select('remote_app_id')
    .lean<{ remote_app_id?: string | null }>();
  return app?.remote_app_id ?? null;
}

export type VoipTokenResult =
  | { ok: true; token: string; expires_at: string; identity: string; message: string; code: null }
  | { ok: false; token: null; expires_at: null; identity: null; message: string; code: 'VOBIZ_NOT_CONFIGURED' | 'IN_APP_UNAVAILABLE' | 'VOBIZ_REJECTED' };

const refusal = (code: Extract<VoipTokenResult, { ok: false }>['code'], message: string): VoipTokenResult => ({
  ok: false,
  token: null,
  expires_at: null,
  identity: null,
  message,
  code,
});

export async function mintVoipToken(userId: string, now: Date = new Date()): Promise<VoipTokenResult> {
  const [auth, appId] = await Promise.all([vobizAuth(), crmCallsAppId()]);
  if (!auth) return refusal('VOBIZ_NOT_CONFIGURED', 'Vobiz is not configured. Set the VOBIZ Auth ID and Auth Token in the Tech portal.');
  if (!appId) return refusal('IN_APP_UNAVAILABLE', 'Talking from the browser needs the CRM calls application on Vobiz. Push it in Tech › Environment › Vobiz apps.');
  const issued = Math.floor(now.getTime() / 1000);
  const exp = issued + VOIP_TOKEN_TTL_SECONDS;
  const res = await vobizRequest(auth, accountPath(auth, '/JWT/Token/'), {
    json: {
      iss: auth.authId,
      sub: userId,
      nbf: issued - NBF_SKEW_SECONDS,
      exp,
      per: { voice: { incoming_allow: false, outgoing_allow: true } },
      app: appId,
    },
  });
  const token = text(res.data.token);
  if (!res.ok || !token) return refusal('VOBIZ_REJECTED', vobizError(res, 'Vobiz did not issue a calling token'));
  return { ok: true, token, expires_at: new Date(exp * 1000).toISOString(), identity: `${userId}_${auth.authId}`, message: 'Ready', code: null };
}
