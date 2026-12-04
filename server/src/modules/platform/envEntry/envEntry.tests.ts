import nodemailer from 'nodemailer';
import {
  recordManualSend,
  WA_CONNECTION_TEST_EVENT_KEY,
} from '@modules/platform/whatsapp/whatsapp.manualLog';
import { GraphQLError } from 'graphql';
import { emailLogService } from '@modules/content/emailLog/emailLog.service';
import { logs } from '@observability/log';
import { uploadToImagekit } from '@modules/platform/upload/upload.service';
import { UserModel } from '@modules/access/user/user.model';
import { resolveOpenAiModel } from '@modules/ai/openaiModels/openaiModels.resolve';
import { SEED_DEFAULTS } from '@modules/ai/openaiModels/openaiModels.types';
import { buildCall, postCall, readAnswer } from '@services/openai/openai.wire';
import { EnvEntryModel, type EnvCategory } from './envEntry.model';
import {
  isConnectionTestable,
  runEnvConnectionCheck,
  type EnvConnectionResult,
} from './envEntry.connection';
import type { EnvEntryConfig } from './envEntry.service';
import { envAttemptService, type EnvTestAttempts } from './envAttempt.service';
import { recordTest } from './envTestLog.service';
import { vobizTestCall } from '@modules/crm/call/vobiz/vobiz.probe';
import { normalizePhone } from '@modules/platform/otp/otp.service';
import {
  msg91Identifier,
  msg91RetryOtp,
  msg91SendOtp,
  msg91VerifyAccessToken,
  msg91VerifyOtp,
  type Msg91Answer,
  type Msg91Credentials,
} from '@modules/platform/msg91/msg91.gateway';

export interface EnvTestRichResult {
  ok: boolean;
  message: string;
  url?: string | null;
  data?: string | null;
  attempts?: EnvTestAttempts;
}

/** Load an entry's category + raw config (incl. secrets) or throw. */
async function rawEntry(id: string): Promise<{ category: EnvCategory; config: EnvEntryConfig }> {
  const doc = await EnvEntryModel.findById(id);
  if (!doc) throw new GraphQLError('Environment entry not found', { extensions: { code: 'NOT_FOUND' } });
  return { category: doc.category as EnvCategory, config: (doc.config ?? {}) as EnvEntryConfig };
}

/** Load an entry's raw config (incl. secrets) or throw. */
async function rawConfig(id: string, expected: EnvCategory): Promise<EnvEntryConfig> {
  const entry = await rawEntry(id);
  if (entry.category !== expected) {
    throw new GraphQLError(`Entry is not a ${expected} entry`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return entry.config;
}

const str = (config: EnvEntryConfig, key: string) => (config[key] == null ? '' : String(config[key]));

async function touch(id: string) {
  await EnvEntryModel.updateOne({ _id: id }, { $set: { last_used_at: new Date() } });
}


/** What a test answers once the entry's attempts for this window are used up. Nothing was sent to the vendor. */
function capReached(attempts: EnvTestAttempts) {
  return {
    ok: false,
    message: `Test limit reached: ${attempts.used} of ${attempts.max} attempts used in the last ${attempts.window_hours} hours. Nothing was sent, so another try cannot lock the account. The limit is set in Environment Variables → Settings.`,
    details: [] as string[],
    attempts,
  };
}

/**
 * Run a test fn and persist its pass/fail outcome before returning it. Every
 * test spends one of the entry's attempts first; one over the cap is answered
 * without running, and without stamping an outcome the credentials never earned.
 */
async function tracked<T extends { ok: boolean; message?: string | null }>(
  id: string,
  kind: string,
  actor: string | null | undefined,
  fn: () => Promise<T>
): Promise<T & { attempts: EnvTestAttempts }> {
  const { allowed, attempts } = await envAttemptService.spend(id);
  if (!allowed) return capReached(attempts) as unknown as T & { attempts: EnvTestAttempts };
  const result = await fn();
  // Stamps the entry's green check AND appends the line to its test history.
  await recordTest({ id, ok: result.ok, message: result.message, kind, actor });
  return { ...result, attempts };
}

/** Digits only — every provider here wants a country code + number, no separators. */
const digits = (value: string) => value.replaceAll(/\D/g, '');

/**
 * Where a live test message goes.
 *
 * A number typed into the dialog wins. Otherwise the SIGNED-IN admin's own
 * profile phone is used, so the common case needs no typing — and so no test
 * number is ever baked into the code, which is how a stale one ends up
 * messaging a stranger.
 */
async function testDestination(provided: string | null | undefined, userId: string | null | undefined) {
  const typed = digits(provided ?? '');
  if (typed) return typed;
  if (!userId) return '';
  const user: any = await UserModel.findById(userId).select('auth.phone').lean();
  const phone = user?.auth?.phone;
  if (!phone?.number) return '';
  return digits(`${phone.extension ?? ''}${phone.number}`);
}

const SMTP_TEST_SUBJECT = 'Duncit Tech — SMTP test email';

export type Msg91TestAction = 'SEND_OTP' | 'RETRY_OTP' | 'VERIFY_OTP' | 'VERIFY_ACCESS_TOKEN';

export interface Msg91TestInput {
  action: Msg91TestAction;
  phone_extension?: string | null;
  phone_number?: string | null;
  req_id?: string | null;
  otp?: string | null;
  retry_channel?: number | null;
  access_token?: string | null;
}

const trimmed = (value?: string | null) => (value ?? '').trim();

/** What each widget step asks MSG91, and what it calls a success. */
const MSG91_STEPS: Record<
  Msg91TestAction,
  {
    missing: (input: Readonly<Msg91TestInput>) => string;
    run: (creds: Msg91Credentials, input: Readonly<Msg91TestInput>) => Promise<Msg91Answer>;
    success: string;
  }
> = {
  SEND_OTP: {
    missing: () => '',
    run: (creds, input) => {
      // The ONE phone normaliser (rule 34) refuses a bad shape before MSG91 bills a send.
      const phone = normalizePhone(input.phone_extension, input.phone_number);
      return msg91SendOtp(creds, msg91Identifier(phone.phone_extension, phone.phone_number));
    },
    success: 'Code sent — the request id is below',
  },
  RETRY_OTP: {
    missing: (input) => (trimmed(input.req_id) ? '' : 'A request id is required'),
    run: (creds, input) => msg91RetryOtp(creds, trimmed(input.req_id), input.retry_channel),
    success: 'Code sent again',
  },
  VERIFY_OTP: {
    missing: (input) =>
      trimmed(input.req_id) && trimmed(input.otp) ? '' : 'A request id and the code are required',
    run: (creds, input) => msg91VerifyOtp(creds, trimmed(input.req_id), trimmed(input.otp)),
    success: 'Code verified — the access token is below',
  },
  VERIFY_ACCESS_TOKEN: {
    missing: (input) => (trimmed(input.access_token) ? '' : 'An access token is required'),
    run: (creds, input) => msg91VerifyAccessToken(creds, trimmed(input.access_token)),
    success: 'MSG91 issued this access token',
  },
};

const impl = {
  /**
   * Prove one entry's credentials against its vendor.
   *
   * Dispatches on the entry's OWN category, so a single mutation covers every
   * provider a connection test makes sense for instead of four near-identical
   * ones. The check itself lives in `envEntry.connection.ts`; this function
   * owns only what needs the database — which entry, whose phone number, and
   * stamping the outcome.
   */
  async connection(
    id: string,
    to: string | null | undefined,
    userId: string | null | undefined
  ): Promise<EnvConnectionResult> {
    const { category, config } = await rawEntry(id);
    // Thrown, not returned: "this category has no connection test" is a bad
    // request, and returning it would stamp a red cross on an entry whose
    // credentials were never actually tried.
    if (!isConnectionTestable(category)) {
      throw new GraphQLError(`${category} has no connection test`, {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    let destination = '';
    if (category === 'AISENSY') {
      destination = await testDestination(to, userId);
      if (!destination) {
        return {
          ok: false,
          message:
            'A WhatsApp number is required — enter one, or add a phone number to your own profile',
          details: [],
        };
      }
    }
    const startedAt = Date.now();
    const result = await runEnvConnectionCheck(category, (key) => str(config, key), {
      to: destination,
    });
    // The AiSensy check SENDS — it is the only call its key can make — so the
    // message it puts out is real and billed, and it belongs in the WhatsApp
    // log for the same reason the SMTP test below reaches Emails > Logs: an
    // empty table is the wrong answer to "did anything actually go out?". The
    // id AiSensy returned stays in the entry's own test history; what this row
    // is for is that the attempt happened at all.
    if (destination) {
      await recordManualSend({
        key: WA_CONNECTION_TEST_EVENT_KEY,
        campaign: str(config, 'campaign_name'),
        destination,
        reason: result.ok ? '' : result.message,
        duration_ms: Date.now() - startedAt,
      });
    }
    if (result.ok) await touch(id);
    return result;
  },

  /**
   * Send a real email through the entry's SMTP config.
   *
   * This keeps its own transport on purpose, unlike every other send in the
   * product. `resolveRuntime` honours an explicit entry only while it is
   * active and otherwise falls back to the category default — so routing a
   * connection test through the shared send would quietly test a DIFFERENT
   * mailbox and report the credentials you were checking as good.
   *
   * Every outcome still reaches the email log, because an SMTP misconfiguration
   * is exactly when someone opens Emails > Logs, and an empty table there was
   * the wrong answer.
   */
  async email(id: string, to: string): Promise<EnvTestRichResult> {
    const logged = (result: EnvTestRichResult, reason?: string) => {
      emailLogService
        .record({
          to: to.trim(),
          subject: SMTP_TEST_SUBJECT,
          category: 'internal',
          status: result.ok ? 'SENT' : 'FAILED',
          reason,
          provider: 'smtp',
          message_id: result.data ?? undefined,
          source: 'TEST',
          source_detail: 'SMTP connection test',
        })
        .catch((error: unknown) => {
          logs.server.warn('emailLog', 'record', { error, subject: SMTP_TEST_SUBJECT });
        });
      return result;
    };

    const config = await rawConfig(id, 'EMAIL');
    const host = str(config, 'host');
    if (!host) return logged({ ok: false, message: 'SMTP host is not configured' }, 'SMTP host is not configured');
    if (!to.trim()) return logged({ ok: false, message: 'Recipient is required' }, 'No recipient address');
    const port = Number(str(config, 'port')) || 587;
    const user = str(config, 'user');
    const pass = str(config, 'password');
    const from = str(config, 'from_address') || user;
    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465 || str(config, 'secure') === 'true',
        auth: user && pass ? { user, pass } : undefined,
      });
      const info = await transporter.sendMail({
        from: str(config, 'from_name') ? `${str(config, 'from_name')} <${from}>` : from,
        to: to.trim(),
        replyTo: str(config, 'reply_to') || undefined,
        subject: SMTP_TEST_SUBJECT,
        html: '<p>This is a <strong>test email</strong> sent from the Duncit Tech portal to verify your SMTP entry.</p>',
      });
      await touch(id);
      const rejected = (info.rejected ?? []).map(String);
      if (rejected.length && !(info.accepted ?? []).length) {
        return logged(
          { ok: false, message: `${host} refused ${rejected.join(', ')}` },
          `Refused by the mail server: ${rejected.join(', ')}`
        );
      }
      return logged({
        ok: true,
        message: `Test email sent to ${to.trim()}`,
        data: String(info.messageId ?? ''),
      });
    } catch (err: any) {
      const message = err?.message || 'Failed to send test email';
      return logged({ ok: false, message }, message);
    }
  },

  /**
   * Upload a browser-supplied file to the entry's ImageKit and return the URL.
   *
   * Runs through `uploadToImagekit` — the same function every real upload calls —
   * with this entry's own private key. That is the whole point: a test that
   * authenticates its own way can pass while production fails, and can fail
   * while production works.
   *
   * This test used to sign the upload with the public key, on the reasoning that
   * browsers upload that way. They no longer do: uploads come through the server
   * over Basic auth on the private key alone. So the signed test was failing on a
   * mechanism nothing uses, and it demanded a public key nothing reads.
   */
  async imagekitUpload(id: string, fileBase64: string, fileName: string): Promise<EnvTestRichResult> {
    const config = await rawConfig(id, 'IMAGEKIT');
    const privateKey = str(config, 'private_key');
    if (!privateKey) return { ok: false, message: 'ImageKit private key is not configured' };
    const raw = fileBase64.includes(',') ? fileBase64.split(',').pop() || '' : fileBase64;
    const bytes = Buffer.from(raw, 'base64');
    if (!bytes.length) return { ok: false, message: 'No file provided' };
    try {
      const uploaded = await uploadToImagekit({
        fileBytes: bytes,
        fileName: fileName || `tech-test-${Date.now()}`,
        folder: '/tech-tests',
        privateKey,
      });
      await touch(id);
      return {
        ok: true,
        message: 'Uploaded to ImageKit the way the product does — private key, no signature.',
        url: uploaded.url,
      };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'ImageKit upload failed' };
    }
  },

  /** Search Pexels with the entry's key; return up to 6 photo URLs as JSON. */
  async pexels(id: string, query: string): Promise<EnvTestRichResult> {
    const config = await rawConfig(id, 'PEXELS');
    const apiKey = str(config, 'api_key');
    if (!apiKey) return { ok: false, message: 'Pexels API key is not configured' };
    try {
      const q = query.trim() || 'nature';
      const res = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=6`, {
        headers: { Authorization: apiKey },
      });
      if (!res.ok) return { ok: false, message: `Pexels rejected the request (HTTP ${res.status})` };
      const json: any = await res.json();
      const urls = (json?.photos ?? []).map((p: any) => p?.src?.medium).filter(Boolean);
      await touch(id);
      return { ok: true, message: `Loaded ${urls.length} photos for "${q}"`, data: JSON.stringify(urls) };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'Pexels request failed' };
    }
  },

  /** Place a real Twilio call to `to` using the entry's credentials. */
  async twilioCall(id: string, to: string): Promise<EnvTestRichResult> {
    const config = await rawConfig(id, 'TWILIO');
    const sid = str(config, 'account_sid');
    const token = str(config, 'auth_token');
    const from = str(config, 'phone_number');
    if (!sid || !token || !from) return { ok: false, message: 'Account SID, auth token and phone number are required' };
    if (!to.trim()) return { ok: false, message: 'Recipient number is required' };
    try {
      const body = new URLSearchParams({
        To: to.trim(),
        From: from,
        Twiml: '<Response><Say>This is a test call from the Duncit Tech portal.</Say></Response>',
      });
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, message: json?.message || `Twilio call failed (HTTP ${res.status})` };
      await touch(id);
      return { ok: true, message: `Call placed to ${to.trim()}`, data: String(json?.sid ?? '') };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'Twilio call failed' };
    }
  },

  /** Place a real Vobiz call to `to` from the entry's own caller ID and credentials. */
  async vobizCall(id: string, to: string): Promise<EnvTestRichResult> {
    const config = await rawConfig(id, 'VOBIZ');
    try {
      const result = await vobizTestCall((key) => str(config, key), to);
      if (result.ok) await touch(id);
      return result;
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Vobiz call failed' };
    }
  },

  /** Run a tiny prompt against an OpenAI entry's API key. */
  async openai(id: string, prompt: string): Promise<EnvTestRichResult> {
    const config = await rawConfig(id, 'OPENAI');
    const apiKey = str(config, 'api_key');
    if (!apiKey) return { ok: false, message: 'API key is not configured' };
    const text = prompt.trim() || 'Say hello in one short sentence.';
    try {
      const base = (str(config, 'base_url') || 'https://api.openai.com/v1').replace(/\/$/, '');
      const resolved = await resolveOpenAiModel({ pinned: str(config, 'model'), kind: 'CHAT', fallback: SEED_DEFAULTS.CHAT });
      const call = buildCall(base, { messages: [{ role: 'user', content: text }], max_tokens: 64 }, resolved);
      const { res, error } = await postCall(base, apiKey, call);
      if (!res.ok) return { ok: false, message: error || `OpenAI error (HTTP ${res.status})` };
      const { content: reply } = await readAnswer(res, call.path);
      await touch(id);
      return { ok: true, message: 'OpenAI responded', data: reply };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'OpenAI request failed' };
    }
  },

  /**
   * One step of the MSG91 OTP widget with this entry's own keys.
   *
   * Each step is a separate press because the steps wait on a person — the
   * code has to arrive on a handset before it can be verified — and `data`
   * hands the next step what it needs. MSG91's refusal is the RESULT here,
   * with its own code, never an exception.
   */
  async msg91(id: string, input: Msg91TestInput): Promise<EnvTestRichResult> {
    const config = await rawConfig(id, 'MSG91');
    const creds = { widget_id: str(config, 'widget_id'), auth_key: str(config, 'auth_key') };
    if (!creds.widget_id || !creds.auth_key) {
      return { ok: false, message: 'Widget ID and auth key are both required' };
    }
    const step = MSG91_STEPS[input.action];
    const missing = step.missing(input);
    if (missing) return { ok: false, message: missing };
    try {
      const answer = await step.run(creds, input);
      if (!answer.ok) {
        return { ok: false, message: `MSG91 refused: ${answer.message} (code ${answer.code})` };
      }
      await touch(id);
      return { ok: true, message: step.success, data: answer.message };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'MSG91 request failed' };
    }
  },

  /** Run a tiny prompt against a Gemini entry's API key. */
  async gemini(id: string, prompt: string): Promise<EnvTestRichResult> {
    const config = await rawConfig(id, 'GEMINI');
    const apiKey = str(config, 'api_key');
    if (!apiKey) return { ok: false, message: 'API key is not configured' };
    const text = prompt.trim() || 'Say hello in one short sentence.';
    try {
      const model = str(config, 'model') || 'gemini-1.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text }] }] }),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, message: json?.error?.message || `Gemini error (HTTP ${res.status})` };
      const reply = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      await touch(id);
      return { ok: true, message: 'Gemini responded', data: reply };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'Gemini request failed' };
    }
  },
};

/**
 * Public interface — every test records its pass/fail outcome on the entry
 * (last_tested_at + last_test_ok) so the table can show a green check, and a
 * line in its test history naming who ran it (`actor`).
 * `rawConfig` throwing (not-found / category mismatch) propagates unchanged.
 */
type Actor = string | null | undefined;

export const envEntryTests = {
  connection: (id: string, to: string | null | undefined, userId: string | null | undefined) =>
    tracked(id, 'CONNECTION', userId, () => impl.connection(id, to, userId)),
  email: (id: string, to: string, actor?: Actor) => tracked(id, 'EMAIL', actor, () => impl.email(id, to)),
  imagekitUpload: (id: string, fileBase64: string, fileName: string, actor?: Actor) =>
    tracked(id, 'IMAGEKIT_UPLOAD', actor, () => impl.imagekitUpload(id, fileBase64, fileName)),
  pexels: (id: string, query: string, actor?: Actor) => tracked(id, 'PEXELS', actor, () => impl.pexels(id, query)),
  twilioCall: (id: string, to: string, actor?: Actor) => tracked(id, 'TWILIO_CALL', actor, () => impl.twilioCall(id, to)),
  vobizCall: (id: string, to: string, actor?: Actor) => tracked(id, 'VOBIZ_CALL', actor, () => impl.vobizCall(id, to)),
  openai: (id: string, prompt: string, actor?: Actor) => tracked(id, 'OPENAI', actor, () => impl.openai(id, prompt)),
  gemini: (id: string, prompt: string, actor?: Actor) => tracked(id, 'GEMINI', actor, () => impl.gemini(id, prompt)),
  // Only a send stamps the entry: it is the step that proves the widget AND the
  // key, while a mistyped code at verify says nothing about either.
  msg91: (id: string, input: Msg91TestInput, actor?: Actor) =>
    input.action === 'SEND_OTP' ? tracked(id, 'MSG91_SEND', actor, () => impl.msg91(id, input)) : impl.msg91(id, input),
};
