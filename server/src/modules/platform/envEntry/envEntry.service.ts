import { GraphQLError } from 'graphql';
import { EnvEntryModel, ENV_CATEGORIES, type EnvCategory } from './envEntry.model';
import { CATEGORY_FIELDS, SECRET_FIELDS } from './envEntry.fields';
import { assertValidEnvConfig, validateEnvConfig } from './envEntry.validation';
import { recordTest } from './envTestLog.service';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import {
  aisensyConnection,
  anthropicConnection,
  appleSignInConnection,
  appStoreConnectConnection,
  githubConnection,
  cloudflareConnection,
  godaddyConnection,
  googleAnalyticsConnection,
  googleDriveConnection,
  googlePlayConnection,
  msg91Connection,
  razorpayConnection,
  serperConnection,
  shiprocketConnection,
  slackConnection,
  socialFacebookConnection,
  socialInstagramConnection,
  socialLinkedInConnection,
  socialThreadsConnection,
  socialXConnection,
  socialYouTubeConnection,
  truecallerConnection,
  whisperConnection,
  type EnvConfigReader,
} from './envEntry.connection';
import { vobizConnection } from '@modules/crm/call/vobiz/vobiz.probe';

const iso = (v: any) => (v instanceof Date ? v.toISOString() : v ?? null);

export type EnvEntryConfig = Record<string, string | number | boolean>;

/**
 * Public projection. The Tech portal is the single, role-gated place to manage
 * credentials, so it shows every value (incl. secrets) behind a client-side
 * eye-toggle — except a write-only secret (env-registry.json `writeOnly`),
 * which never leaves the server once saved. `secrets` still flags which fields
 * hold a value so the UI can mark presence even when a value is blank.
 */
const toPublicConfig = (category: EnvCategory, config: EnvEntryConfig) => {
  const fields = CATEGORY_FIELDS[category];
  const values: Record<string, string | number | boolean | null> = {};
  const secrets: Record<string, boolean> = {};
  for (const field of fields) {
    values[field.name] = field.writeOnly ? null : ((config[field.name] as any) ?? null);
    if (field.secret) secrets[`has_${field.name}`] = Boolean(config[field.name]);
  }
  return { values, secrets };
};

const pub = (doc: any) => {
  const o = doc.toObject();
  const { values, secrets } = toPublicConfig(o.category, o.config ?? {});
  return {
    id: String(o._id),
    name: o.name,
    category: o.category as EnvCategory,
    description: o.description,
    is_default: o.is_default,
    is_active: o.is_active,
    assigned_portals: o.assigned_portals as string[],
    // Flattened key/value pairs the UI renders (non-secret only).
    config: Object.entries(values).map(([key, value]) => ({
      key,
      value: value === null ? '' : String(value),
    })),
    secrets: Object.entries(secrets).map(([key, present]) => ({ key, present })),
    last_used_at: iso(o.last_used_at),
    last_tested_at: iso(o.last_tested_at),
    last_test_ok: o.last_test_ok ?? null,
    created_at: iso(o.created_at),
    updated_at: iso(o.updated_at),
  };
};

/** Allowlists for the shared table engine (envEntriesTable — DUNCIT TABLE CONTRACT v1). */
const ENV_ENTRY_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['name', 'description'],
  sortFields: {
    name: 'name',
    category: 'category',
    is_default: 'is_default',
    is_active: 'is_active',
    last_tested_at: 'last_tested_at',
    last_test_ok: 'last_test_ok',
    last_used_at: 'last_used_at',
    created_at: 'created_at',
    updated_at: 'updated_at',
    assigned_portals: 'assigned_portals',
  },
  filterFields: {
    name: { type: 'string' },
    last_tested_at: { type: 'date' },
    category: { type: 'enum' },
    is_default: { type: 'boolean' },
    is_active: { type: 'boolean' },
    last_test_ok: { type: 'boolean' },
    // eq on a portal key matches array membership in mongo (assigned_portals is [String]).
    assigned_portals: { type: 'string' },
    created_at: { type: 'date' },
  },
  defaultSort: { category: 1, is_default: -1, name: 1 },
};

function notFound(): never {
  throw new GraphQLError('Environment entry not found', { extensions: { code: 'NOT_FOUND' } });
}

/** Don't overwrite a secret when the incoming value is blank/undefined. */
function mergeConfig(existing: EnvEntryConfig, input: EnvEntryConfig): EnvEntryConfig {
  const next: EnvEntryConfig = { ...existing };
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (SECRET_FIELDS.includes(key) && (value === null || value === '')) continue;
    next[key] = value as any;
  }
  return next;
}

async function clearOtherDefaults(category: EnvCategory, exceptId?: string) {
  await EnvEntryModel.updateMany(
    { category, _id: { $ne: exceptId }, is_default: true },
    { $set: { is_default: false } }
  );
}

type TestResult = { ok: boolean; message: string };
type ConfigStr = EnvConfigReader;

async function probeImagekit(str: ConfigStr): Promise<TestResult> {
  if (!str('private_key')) return { ok: false, message: 'Private key is required' };
  const auth = 'Basic ' + Buffer.from(str('private_key') + ':').toString('base64');
  const res = await fetch('https://api.imagekit.io/v1/files?limit=1', { headers: { Authorization: auth } });
  return res.ok ? { ok: true, message: 'ImageKit credentials are valid' } : { ok: false, message: `ImageKit rejected the key (HTTP ${res.status})` };
}

async function probePexels(str: ConfigStr): Promise<TestResult> {
  if (!str('api_key')) return { ok: false, message: 'API key is required' };
  const res = await fetch('https://api.pexels.com/v1/curated?per_page=1', { headers: { Authorization: str('api_key') } });
  return res.ok ? { ok: true, message: 'Pexels API key is valid' } : { ok: false, message: `Pexels rejected the key (HTTP ${res.status})` };
}

/**
 * One request of the key's 100 a minute; Pixabay answers 400 to a key it does
 * not know. A space pasted inside the key is dropped, as Reel Studio's
 * searches drop it (reel.pixabay.ts `pixabayKey`), so the test proves the key
 * the searches will send.
 */
async function probePixabay(str: ConfigStr): Promise<TestResult> {
  const key = [...str('api_key')].filter((ch) => ch.trim() !== '').join('');
  if (!key) return { ok: false, message: 'API key is required' };
  const res = await fetch(`https://pixabay.com/api/?key=${encodeURIComponent(key)}&q=test&per_page=3`);
  return res.ok ? { ok: true, message: 'Pixabay API key is valid' } : { ok: false, message: `Pixabay rejected the key (HTTP ${res.status})` };
}

/** Jamendo answers 200 with headers.status "failed" to a client id it does not know. */
async function probeJamendo(str: ConfigStr): Promise<TestResult> {
  const clientId = str('client_id');
  if (!clientId) return { ok: false, message: 'Client ID is required' };
  const res = await fetch(`https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}&format=json&limit=1`);
  const json = (await res.json().catch(() => ({}))) as { headers?: { status?: string; error_message?: string } };
  if (res.ok && json.headers?.status === 'success') return { ok: true, message: 'Jamendo client ID is valid' };
  return { ok: false, message: json.headers?.error_message || `Jamendo rejected the client ID (HTTP ${res.status})` };
}

async function probeGoogleMaps(str: ConfigStr): Promise<TestResult> {
  if (!str('maps_api_key')) return { ok: false, message: 'Maps API key is required' };
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=test&key=${encodeURIComponent(str('maps_api_key'))}`;
  const res = await fetch(url);
  const json: any = await res.json().catch(() => ({}));
  if (json?.status === 'REQUEST_DENIED') return { ok: false, message: json.error_message || 'Google denied the request' };
  return { ok: true, message: 'Google Maps API key is valid' };
}

async function probeGoogleOauth(str: ConfigStr): Promise<TestResult> {
  if (!str('client_id')) return { ok: false, message: 'OAuth Client ID is required' };
  // Client ID is public; the real test is the interactive browser sign-in.
  return { ok: true, message: 'Client ID set — run the OAuth sign-in test to verify' };
}

async function probeTwilio(str: ConfigStr): Promise<TestResult> {
  if (!str('account_sid') || !str('auth_token')) return { ok: false, message: 'Account SID and auth token are required' };
  const auth = 'Basic ' + Buffer.from(`${str('account_sid')}:${str('auth_token')}`).toString('base64');
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(str('account_sid'))}.json`, { headers: { Authorization: auth } });
  return res.ok ? { ok: true, message: 'Twilio credentials are valid' } : { ok: false, message: `Twilio rejected the credentials (HTTP ${res.status})` };
}

async function probeOpenai(str: ConfigStr): Promise<TestResult> {
  if (!str('api_key')) return { ok: false, message: 'API key is required' };
  const base = (str('base_url') || 'https://api.openai.com/v1').replace(/\/$/, '');
  const res = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${str('api_key')}` } });
  return res.ok ? { ok: true, message: 'OpenAI key is valid' } : { ok: false, message: `OpenAI rejected the key (HTTP ${res.status})` };
}

async function probeGemini(str: ConfigStr): Promise<TestResult> {
  if (!str('api_key')) return { ok: false, message: 'API key is required' };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(str('api_key'))}`);
  return res.ok ? { ok: true, message: 'Gemini key is valid' } : { ok: false, message: `Gemini rejected the key (HTTP ${res.status})` };
}

async function probeServam(str: ConfigStr): Promise<TestResult> {
  if (!str('api_key')) return { ok: false, message: 'API key is required' };
  const base = (str('base_url') || 'https://api.sarvam.ai').replace(/\/$/, '');
  const res = await fetch(`${base}/v1/models`, { headers: { Authorization: `Bearer ${str('api_key')}` } });
  // Sarvam may not expose /models; any non-auth error still means the key was accepted.
  if (res.status === 401 || res.status === 403) return { ok: false, message: `Servam rejected the key (HTTP ${res.status})` };
  return { ok: true, message: 'Servam API key is set' };
}

/**
 * Slack, ShipRocket, Razorpay and AiSensy are NOT probed here.
 *
 * Their checks are the same calls the Tech portal's "Test connection" button
 * makes, so they live once in `envEntry.connection.ts` and both entry points
 * share them — a second copy here is how the button and the table's green
 * check end up disagreeing about the same credential (rule 34). AiSensy is
 * called with no destination on purpose: listing entries must never spend a
 * real WhatsApp message.
 */
const ENV_PROBES: Partial<Record<EnvCategory, (str: ConfigStr) => Promise<TestResult>>> = {
  IMAGEKIT: probeImagekit,
  PEXELS: probePexels,
  PIXABAY: probePixabay,
  JAMENDO: probeJamendo,
  GOOGLE_MAPS: probeGoogleMaps,
  GOOGLE_OAUTH: probeGoogleOauth,
  TWILIO: probeTwilio,
  OPENAI: probeOpenai,
  GEMINI: probeGemini,
  SERVAM: probeServam,
  WHISPER: whisperConnection,
  VOBIZ: vobizConnection,
  RAZORPAY: razorpayConnection,
  SHIPROCKET: shiprocketConnection,
  SLACK: slackConnection,
  AISENSY: (str) => aisensyConnection(str),
  GITHUB: githubConnection,
  GOOGLE_PLAY: googlePlayConnection,
  GOOGLE_DRIVE: googleDriveConnection,
  GOOGLE_ANALYTICS: googleAnalyticsConnection,
  MSG91: msg91Connection,
  APPLE_SIGNIN: appleSignInConnection,
  APP_STORE_CONNECT: appStoreConnectConnection,
  GODADDY: godaddyConnection,
  CLOUDFLARE: cloudflareConnection,
  SOCIAL_INSTAGRAM: socialInstagramConnection,
  SOCIAL_FACEBOOK: socialFacebookConnection,
  SOCIAL_THREADS: socialThreadsConnection,
  SOCIAL_YOUTUBE: socialYouTubeConnection,
  SOCIAL_LINKEDIN: socialLinkedInConnection,
  SOCIAL_X: socialXConnection,
  TRUECALLER: truecallerConnection,
  SERPER: serperConnection,
  ANTHROPIC: anthropicConnection,
};

/** Probe a category's credentials against its upstream API. Pure fetch. */
export async function testEnvConnection(
  category: EnvCategory,
  config: EnvEntryConfig
): Promise<TestResult> {
  const str = (k: string) => (config[k] == null ? '' : String(config[k]));
  try {
    const probe = ENV_PROBES[category];
    if (probe) return await probe(str);
    // EMAIL (SMTP) — no cheap unauthenticated probe; validate required fields.
    if (!str('host')) return { ok: false, message: 'SMTP host is required' };
    return { ok: true, message: `SMTP host ${str('host')} looks configured` };
  } catch (err: any) {
    return { ok: false, message: `Connection failed: ${err?.message || err}` };
  }
}

export const envEntryService = {
  /** `category` may be a list: a caller confined to some categories reads any of them. */
  async list(filter: { category?: EnvCategory | readonly EnvCategory[] | null; is_active?: boolean | null }) {
    const query: any = {};
    if (typeof filter.category === 'string') query.category = filter.category;
    else if (filter.category) query.category = { $in: filter.category };
    if (filter.is_active != null) query.is_active = filter.is_active;
    const docs = await EnvEntryModel.find(query).sort({ category: 1, is_default: -1, name: 1 });
    return docs.map(pub);
  },

  /** Server-side table page (search/filter/sort/paginate) for the envEntriesTable query. */
  async table(input?: TableQueryInput | null, baseFilter: Record<string, unknown> = {}) {
    const { docs, total, page, page_size } = await runTableQuery(
      EnvEntryModel,
      baseFilter,
      input,
      ENV_ENTRY_TABLE_CONFIG
    );
    return { rows: docs.map(pub), total, page, page_size };
  },

  async get(id: string) {
    const doc = await EnvEntryModel.findById(id);
    return doc ? pub(doc) : null;
  },

  async create(input: {
    name: string;
    category: EnvCategory;
    description?: string | null;
    is_default?: boolean | null;
    is_active?: boolean | null;
    config?: EnvEntryConfig | null;
    assigned_portals?: string[] | null;
  }, options: { enforceRequired?: boolean } = {}) {
    if (!ENV_CATEGORIES.includes(input.category)) {
      throw new GraphQLError('Unsupported environment category', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    // An import restores what an operator already had, so only formats apply there.
    assertValidEnvConfig(CATEGORY_FIELDS[input.category], input.config ?? {}, { creating: options.enforceRequired !== false });
    const created = await EnvEntryModel.create({
      name: input.name.trim(),
      category: input.category,
      description: input.description ?? '',
      is_default: !!input.is_default,
      is_active: input.is_active !== false,
      config: mergeConfig({}, input.config ?? {}),
      assigned_portals: input.assigned_portals ?? [],
    });
    // First entry in a category becomes the implicit default.
    const count = await EnvEntryModel.countDocuments({ category: created.category });
    if (created.is_default || count === 1) {
      created.is_default = true;
      await created.save();
      await clearOtherDefaults(created.category, String(created._id));
    }
    return pub(created);
  },

  async update(
    id: string,
    input: {
      name?: string | null;
      description?: string | null;
      is_default?: boolean | null;
      is_active?: boolean | null;
      config?: EnvEntryConfig | null;
      assigned_portals?: string[] | null;
    }
  ) {
    const existing = await EnvEntryModel.findById(id);
    if (!existing) notFound();
    if (input.name != null) existing.name = input.name.trim();
    if (input.description != null) existing.description = input.description;
    if (input.is_default != null) existing.is_default = input.is_default;
    if (input.is_active != null) existing.is_active = input.is_active;
    if (input.config) {
      assertValidEnvConfig(CATEGORY_FIELDS[existing.category as EnvCategory], input.config, { creating: false });
      existing.config = mergeConfig((existing.config ?? {}) as EnvEntryConfig, input.config);
    }
    if (input.assigned_portals != null) existing.assigned_portals = input.assigned_portals;
    await existing.save();
    if (existing.is_default) await clearOtherDefaults(existing.category as EnvCategory, String(existing._id));
    return pub(existing);
  },

  async remove(id: string) {
    const doc = await EnvEntryModel.findByIdAndDelete(id);
    if (!doc) notFound();
    // If we removed the default, promote another active entry in the category.
    if (doc.is_default) {
      const next = await EnvEntryModel.findOne({ category: doc.category, is_active: true }).sort({ name: 1 });
      if (next) {
        next.is_default = true;
        await next.save();
      }
    }
    return true;
  },

  async setDefault(id: string) {
    const doc = await EnvEntryModel.findById(id);
    if (!doc) notFound();
    doc.is_default = true;
    await doc.save();
    await clearOtherDefaults(doc.category as EnvCategory, String(doc._id));
    return pub(doc);
  },

  async test(id: string, actor?: string | null) {
    const doc = await EnvEntryModel.findById(id);
    if (!doc) notFound();
    const result = await testEnvConnection(doc.category as EnvCategory, (doc.config ?? {}) as EnvEntryConfig);
    await recordTest({ id: String(doc._id), ok: result.ok, message: result.message, kind: 'QUICK', actor });
    return result;
  },

  /**
   * Restore entries from an exported file. Matching is on category + name
   * because an export exists to be carried between environments, where the
   * ids of the machine it came from mean nothing.
   *
   * An existing name is updated through the same path the edit form uses, so
   * a blank secret in the file leaves the running credential alone instead of
   * emptying it.
   */
  async importEntries(
    entries: Array<{
      name: string;
      category: EnvCategory;
      description?: string | null;
      is_default?: boolean | null;
      is_active?: boolean | null;
      assigned_portals?: string[] | null;
      config: EnvEntryConfig;
    }>
  ) {
    const created: string[] = [];
    const updated: string[] = [];
    const skipped: string[] = [];

    const importOne = async (entry: (typeof entries)[number]) => {
      const name = entry.name.trim();
      if (!name || !ENV_CATEGORIES.includes(entry.category)) {
        skipped.push(`${entry.name || '(unnamed)'} (${entry.category})`);
        return;
      }
      // A bad value skips just that entry (with the reason) instead of aborting the file half-way.
      const [issue] = validateEnvConfig(CATEGORY_FIELDS[entry.category], entry.config, { creating: false });
      if (issue) {
        skipped.push(`${entry.category} · ${name} — ${issue.message}`);
        return;
      }
      const existing = await EnvEntryModel.findOne({ category: entry.category, name });
      if (existing) {
        await this.update(String(existing._id), { ...entry, name });
        updated.push(`${entry.category} · ${name}`);
      } else {
        await this.create({ ...entry, name }, { enforceRequired: false });
        created.push(`${entry.category} · ${name}`);
      }
    };

    // One entry after the other, never together: a later row can update the entry an
    // earlier one just created, and two creates would race the unique-name check.
    await entries.reduce<Promise<void>>((previous, entry) => previous.then(() => importOne(entry)), Promise.resolve());

    return { created, updated, skipped };
  },

  /** Replace the full set of entries assigned to a portal (edited from the map page). */
  async setPortalAssignments(portalKey: string, entryIds: string[]) {
    const key = portalKey.trim();
    if (!key) throw new GraphQLError('Portal key is required', { extensions: { code: 'BAD_USER_INPUT' } });
    const ids = new Set(entryIds);
    // Add the portal to selected entries, remove from the rest.
    await EnvEntryModel.updateMany({ _id: { $in: Array.from(ids) } }, { $addToSet: { assigned_portals: key } });
    await EnvEntryModel.updateMany(
      { _id: { $nin: Array.from(ids) }, assigned_portals: key },
      { $pull: { assigned_portals: key } }
    );
    const docs = await EnvEntryModel.find({ assigned_portals: key }).sort({ category: 1, name: 1 });
    return docs.map(pub);
  },

  async listForPortal(portalKey: string) {
    const docs = await EnvEntryModel.find({ assigned_portals: portalKey.trim() }).sort({ category: 1, name: 1 });
    return docs.map(pub);
  },

  /**
   * Raw runtime config (incl. secrets) for a category. Honours a specific id,
   * else the active default. Used by resolveRuntimeField + service callers.
   */
  async resolveRuntime(category: EnvCategory, entryId?: string | null) {
    if (entryId) {
      const doc = await EnvEntryModel.findById(entryId);
      if (doc?.is_active) return { id: String(doc._id), name: doc.name, config: (doc.config ?? {}) as EnvEntryConfig };
    }
    const fallback = await EnvEntryModel.findOne({ category, is_active: true, is_default: true });
    if (fallback) return { id: String(fallback._id), name: fallback.name, config: (fallback.config ?? {}) as EnvEntryConfig };
    return null;
  },

  /**
   * Resolve the entry a given portal should use for a category:
   *   1. an active entry of that category assigned to the portal,
   *   2. else the category's active default (so every portal gets the default
   *      when nothing else is assigned).
   */
  async resolveForPortal(portalKey: string, category: EnvCategory) {
    const assigned = await EnvEntryModel.findOne({
      category,
      is_active: true,
      assigned_portals: portalKey.trim(),
    }).sort({ is_default: -1, name: 1 });
    if (assigned) return { id: String(assigned._id), name: assigned.name, config: (assigned.config ?? {}) as EnvEntryConfig };
    return this.resolveRuntime(category);
  },
};

export { maskSecret } from './envEntry.fields';
