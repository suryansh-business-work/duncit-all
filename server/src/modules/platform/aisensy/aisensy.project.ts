import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { logs } from '@observability/log';
import { AISENSY_PROJECT_ID_RE, aisensyCredentials } from './aisensy.accounts';
import { recordApiCall, type AisensyApiCall } from './aisensy.logs.service';
import { projectIds, projectOperation } from './aisensy.logs.ops';
import { describeFetchError } from './aisensy.transport';

/**
 * AiSensy Project API — the READ side of AiSensy.
 *
 * The campaign key (aisensy.gateway) only SENDS; it cannot read a campaign or a
 * template back. That needs this second, project-scoped credential, which the
 * Tech portal holds as Project ID + Project API Key.
 *
 * Confirmed from AiSensy's Project API reference (aisensy.stoplight.io): the
 * base is `{host}/project-apis/v1/project/{project_id}`, auth is the
 * `X-AiSensy-Project-API-Pwd` header. "Get Campaigns" is — despite its name —
 * a POST of `{skip, limit, campaignType}` to `/campaigns` (a GET 404s), and
 * templates come from a GET on `/wa_template/` (trailing slash as documented,
 * `limit` capped at 100). The project id must be the 24-hex id from the
 * AiSensy dashboard, not the project's display name.
 */
const DEFAULT_BASE_URL = 'https://apis.aisensy.com';
const CAMPAIGNS_PATH = 'campaigns';
const TEMPLATES_PATH = 'wa_template/';
/** AiSensy's own per-page ceiling; asking for more returns 100 anyway. */
const PAGE_SIZE = 100;
/** A backstop, not a real bound — 20 pages is 2000 rows, far past any project. */
const MAX_PAGES = 20;

interface ProjectConfig {
  projectId: string;
  key: string;
  baseUrl: string;
}

/** Which AiSensy number a Project API call is for; absent or `default` is the Tech-portal number. */
export type AisensyAccountKey = string | null | undefined;

const trimmed = (v: unknown) => String(v ?? '').trim();

/** One number's project credentials, or null when they are not set. The host is shared by every number. */
export async function projectConfig(account?: AisensyAccountKey): Promise<ProjectConfig | null> {
  const [credentials, baseUrl] = await Promise.all([
    aisensyCredentials(account),
    getRuntimeEnvValue('AISENSY_PROJECT_API_BASE_URL'),
  ]);
  if (!credentials.projectId || !credentials.projectKey) return null;
  return {
    projectId: credentials.projectId,
    key: credentials.projectKey,
    baseUrl: (trimmed(baseUrl) || DEFAULT_BASE_URL).replace(/\/$/, ''),
  };
}

export async function isProjectApiConfigured(account?: AisensyAccountKey): Promise<boolean> {
  return (await projectConfig(account)) !== null;
}

const notConfigured = () =>
  new GraphQLError('Add the AiSensy Project ID and Project API Key in the Tech portal', {
    extensions: { code: 'BAD_REQUEST' },
  });

const badProjectId = () =>
  new GraphQLError(
    'AiSensy Project ID must be the 24-character id from your dashboard URL (app.aisensy.com/projects/<id>), not the project name — fix it in the Tech portal',
    { extensions: { code: 'BAD_REQUEST' } }
  );

/** Longer than any answer takes; a hung read must not hold up whatever waits on it. */
const TIMEOUT_MS = 30_000;

interface ProjectCall {
  method: string;
  path: string;
  postBody?: Record<string, unknown>;
  account?: AisensyAccountKey;
}

/** The answer as text, or null when it is not JSON (the log then keeps the text itself). */
const jsonOrNull = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
};

/**
 * One Project API round trip, recorded in `aisensy_api_logs` whatever its
 * outcome: an answer of any status, or a request that never got one. The
 * record is written after the fact and cannot fail the call.
 */
async function loggedFetch(url: string, init: RequestInit, call: ProjectCall): Promise<{ res: Response; body: string }> {
  const operation = projectOperation(call.method, call.path);
  const startedAt = Date.now();
  const logCall = (outcome: Pick<AisensyApiCall, 'ok' | 'status_code' | 'error' | 'response'>, answer: unknown) =>
    recordApiCall({
      operation,
      method: call.method,
      url,
      duration_ms: Date.now() - startedAt,
      request: call.postBody,
      account: call.account,
      ...projectIds(operation, call.path, call.postBody, answer),
      ...outcome,
    });
  try {
    const res = await fetch(url, init);
    const body = await res.text();
    logCall({ ok: res.ok, status_code: res.status, error: res.ok ? '' : `HTTP ${res.status}`, response: body }, jsonOrNull(body));
    return { res, body };
  } catch (error) {
    logCall({ ok: false, status_code: null, error: describeFetchError(error) }, null);
    throw error;
  }
}

export async function projectRequest(
  path: string,
  postBody?: Record<string, unknown>,
  /** Only for verbs that carry no body — DELETE. A body always means POST. */
  bodylessMethod?: 'DELETE',
  /** The number to call as; absent is the Tech-portal number. */
  account?: AisensyAccountKey
): Promise<unknown> {
  const config = await projectConfig(account);
  if (!config) throw notConfigured();
  if (!AISENSY_PROJECT_ID_RE.test(config.projectId)) throw badProjectId();
  // The project itself is the bare address: a trailing slash there is a 404.
  const project = `${config.baseUrl}/project-apis/v1/project/${config.projectId}`;
  const url = path ? `${project}/${path}` : project;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-AiSensy-Project-API-Pwd': config.key,
  };
  const init: RequestInit = { headers, signal: AbortSignal.timeout(TIMEOUT_MS) };
  if (bodylessMethod) init.method = bodylessMethod;
  if (postBody) {
    init.method = 'POST';
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(postBody);
  }
  const method = init.method ?? 'GET';
  const { res, body } = await loggedFetch(url, init, { method, path, postBody, account });
  if (!res.ok) {
    // The URL is in the message on purpose: a 404 here means the path, not the
    // credentials, and the reader needs to see which path was asked for.
    throw new GraphQLError(`AiSensy Project API: ${method} ${url} → HTTP ${res.status} ${body.slice(0, 200)}`, {
      extensions: { code: 'BAD_GATEWAY' },
    });
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new GraphQLError(`AiSensy Project API returned a non-JSON body for ${path}`, {
      extensions: { code: 'BAD_GATEWAY' },
    });
  }
}

/** The first array within `depth` levels of a payload, or null. */
function firstArray(value: unknown, depth: number): Record<string, any>[] | null {
  if (Array.isArray(value)) return value;
  if (depth === 0 || !value || typeof value !== 'object') return null;
  for (const entry of Object.values(value as Record<string, unknown>)) {
    const found = firstArray(entry, depth - 1);
    if (found) return found;
  }
  return null;
}

/**
 * AiSensy wraps a collection under its own key per endpoint, and sometimes puts
 * that wrapper inside a `data` envelope on top — so the search goes two levels
 * deep rather than betting on one wrapper name.
 *
 * A miss here does not read as an error: it reads as "this project holds no
 * campaigns", and every caller believes it, which is how one press of Reconcile
 * could unbind every scenario. `catalogue` in whatsapp.admin refuses that
 * answer for exactly this reason.
 */
function toArray(payload: unknown): Record<string, any>[] {
  return firstArray(payload, 2) ?? [];
}

export interface AisensyCampaign {
  /** AiSensy's own id, which its delivery figures are read by. */
  id?: string;
  name: string;
  status: string;
  template_name: string;
  type: string;
  /**
   * The header asset this campaign was configured with, if any.
   *
   * IT LIVES ON THE CAMPAIGN, NOT THE TEMPLATE. Every template this project
   * holds reports an empty `header_format`, which reads as "no template here
   * needs media" and is wrong: the media is attached when the campaign is built
   * in the AiSensy console, and the v2 send endpoint then REQUIRES it on every
   * message — a send without it comes back `Media URL Missing (HTTP 400)`.
   * Reading it here is what lets a send supply what the campaign already
   * expects.
   */
  media_url: string;
  media_filename: string;
  /**
   * The template it sends, as AiSensy answers it inside the campaign itself.
   * The template list stops at its first page once a project holds more than a
   * hundred, so for a newer template this is the only place it can be read.
   */
  template?: AisensyTemplate | null;
}

/** One interactive button under the message — what AiSensy calls a
 * `call_to_action` entry. */
export interface AisensyTemplateButton {
  /** URL or PHONE_NUMBER. */
  type: string;
  /** The label WhatsApp draws on the button. */
  text: string;
  /** A URL button's link with its {{n}} intact; empty for every other kind. */
  url: string;
  /**
   * The {{n}} the link carries, or 0 when it is static.
   *
   * AiSensy numbers a dynamic link AFTER the body's own variables — a body with
   * six variables gives the link {{7}} — so this is the parameter's position on
   * the template, not the button's. Its value never travels in `templateParams`
   * (see {@link CampaignButton} in aisensy.gateway).
   */
  url_param: number;
}

export interface AisensyTemplate {
  /** AiSensy's own id — the only handle `deleteTemplate` accepts. */
  id: string;
  name: string;
  status: string;
  category: string;
  language: string;
  /** The template's BODY text, with its {{1}} placeholders intact. */
  body: string;
  /** How many variables the body expects — the number of params a send needs. */
  param_count: number;
  /** The HEADER component's text — empty for a media header or no header. */
  header: string;
  /** TEXT, IMAGE, VIDEO, FILE — empty when the template has no header. */
  header_format: string;
  /** Whether every message on this template must carry a header asset. */
  needs_media: boolean;
  /** The small grey line under the body, when the template has one. */
  footer: string;
  /** The button labels WhatsApp draws under the message, in order. */
  buttons: string[];
  /** The interactive buttons in full — the only place a dynamic link shows up. */
  cta_buttons: AisensyTemplateButton[];
  /** Meta's reason for a REJECTED template, as AiSensy relays it. Empty otherwise. */
  rejected_reason: string;
  /** Meta's quality rating for the template (GREEN / YELLOW / RED / UNKNOWN), when AiSensy relays it. */
  quality: string;
}

const str = (row: Record<string, any>, ...keys: string[]) => {
  for (const key of keys) {
    const value = trimmed(row[key]);
    if (value) return value;
  }
  return '';
};

/** One component out of a WhatsApp template definition — HEADER, BODY, FOOTER
 * or BUTTONS. A template carries at most one of each. */
function componentOf(row: Record<string, any>, type: string): Record<string, any> | null {
  const components = Array.isArray(row.components) ? row.components : [];
  return components.find((c: any) => String(c?.type ?? '').toUpperCase() === type) ?? null;
}

const arrayOf = (value: unknown): any[] => (Array.isArray(value) ? value : []);

/**
 * The body without the buttons AiSensy appends to it.
 *
 * Its `text` is the body with EVERY button written after it as ` | [title,value]`
 * — AiSensy's own example reads `hi | [call,918116856153] | [go to,https://a@b.com]`.
 * Cut off one trailing pair at a time rather than by regex: a pattern that
 * matches the whole run backtracks over long bodies (S8786).
 */
function withoutButtons(text: string): string {
  let out = text.trimEnd();
  while (out.endsWith(']')) {
    const open = out.lastIndexOf('[');
    if (open <= 0) break;
    const before = out.slice(0, open).trimEnd();
    if (!before.endsWith('|')) break;
    out = before.slice(0, -1).trimEnd();
  }
  return out;
}

/**
 * The BODY component's text.
 *
 * The Project API answers with no components at all, so this lands on `text`.
 * The buttons are cut off it: left in, a preview shows the junk and
 * {@link paramCount} counts a {{n}} that lives in a button's link rather than
 * in the message.
 */
function bodyText(row: Record<string, any>): string {
  const body = trimmed(componentOf(row, 'BODY')?.text) || trimmed(row.body) || trimmed(row.text);
  return withoutButtons(body);
}

/** Header kinds whose asset has to travel with every message. AiSensy says FILE
 * where Meta says DOCUMENT. */
const MEDIA_FORMATS = new Set(['IMAGE', 'VIDEO', 'FILE', 'DOCUMENT']);

/** Whether a template's header is an asset the send has to supply. */
export const needsMedia = (headerFormat: string): boolean =>
  MEDIA_FORMATS.has(headerFormat.toUpperCase());

/**
 * The header, as WhatsApp draws it: a bold line, or a media placeholder whose
 * kind is all a preview can show — the media itself is chosen per send.
 *
 * The component branch is for a Meta-shaped row. The Project API is not one —
 * its template model has no components at all — and carries the header kind in
 * the TOP-LEVEL `type` (TEXT | IMAGE | VIDEO | FILE). Reading only the
 * component is why every template used to report an empty `header_format`,
 * which reads as "no template here needs media" and is how a media campaign
 * reached AiSensy with nothing attached.
 */
function headerOf(row: Record<string, any>): { header: string; header_format: string } {
  const component = componentOf(row, 'HEADER');
  if (component) {
    return {
      header: trimmed(component.text),
      header_format: (trimmed(component.format) || 'TEXT').toUpperCase(),
    };
  }
  const type = str(row, 'type', 'header_type', 'headerType').toUpperCase();
  if (needsMedia(type)) return { header: '', header_format: type };
  const header = str(row, 'header_text', 'headerText') || trimmed(row.header?.text);
  return { header, header_format: header ? 'TEXT' : '' };
}

/** URL / PHONE_NUMBER as one word — AiSensy writes a phone button's type as
 * "Phone Number" where Meta writes "PHONE_NUMBER". */
const buttonType = (raw: unknown) => trimmed(raw).toUpperCase().replaceAll(' ', '_');

/** The {{n}} a link carries, or 0 when it is static. */
function urlParam(url: string): number {
  const match = /\{\{(\d+)\}\}/.exec(url);
  return match ? Number(match[1]) : 0;
}

/**
 * The interactive buttons, in the order they sit on the template — which is the
 * order AiSensy's send endpoint indexes them by.
 *
 * The Project API returns `call_to_action` ({type, button_title, button_value})
 * rather than a BUTTONS component, so reading only the component left this
 * permanently empty and nothing knew a template had a dynamic link at all. A
 * template whose `message_action_type` is "All" keeps the same rows under
 * `buttons` instead, with `call_to_action` empty.
 */
function ctaButtons(row: Record<string, any>): AisensyTemplateButton[] {
  const fromComponent = arrayOf(componentOf(row, 'BUTTONS')?.buttons).map((button) => ({
    type: button?.type,
    text: button?.text,
    url: button?.url,
  }));
  const actions = arrayOf(row.call_to_action);
  const fromProject = (actions.length > 0 ? actions : arrayOf(row.buttons)).map((button) => ({
    type: button?.type,
    text: button?.button_title,
    // `button_value` is the link on a URL button and the number on a phone one.
    url: buttonType(button?.type) === 'URL' ? button?.button_value : '',
  }));
  return [...fromComponent, ...fromProject]
    .map((button) => {
      const url = trimmed(button.url);
      return { type: buttonType(button.type), text: trimmed(button.text), url, url_param: urlParam(url) };
    })
    .filter((button) => button.text || button.url);
}

/**
 * Every row across every page. AiSensy caps a page at {@link PAGE_SIZE} and
 * offers no cursor, so a full list is a walk over `skip`.
 *
 * The walk ends on a short page. The identity guard is the other half of it:
 * an endpoint that ignores `skip` answers every request with page one, which
 * without the guard would spin to {@link MAX_PAGES} and return 2000 copies of
 * the same 100 rows. Both halves matter — the project is at 68 campaigns and 71
 * templates against a 100 ceiling, so this stops silently truncating the moment
 * the missing scenarios get their campaigns.
 */
/** Where the next page starts: AiSensy's own cursor when it gave one, else an offset. */
export interface PageCursor {
  skip: number;
  /** 1-based page number for the same offset — sent beside `skip` for an endpoint that reads that instead. */
  page: number;
  after: string;
}

/** Every row a walk could read, and whether AiSensy stopped it short. */
export interface ListResult {
  rows: Record<string, unknown>[];
  /**
   * True when a full page came back holding nothing new and no cursor: the
   * endpoint ignored every way of asking for the next page, so rows past the
   * first page exist but cannot be read. Said out loud rather than returned as
   * a silently short list.
   */
  truncated: boolean;
}

/** AiSensy's cursor for the next page, when its answer carries one (`paging.cursors.after`). */
export function nextCursorOf(payload: unknown): string {
  const paging = (payload as { paging?: { cursors?: { after?: unknown }; next?: unknown } } | null)?.paging;
  const after = paging?.cursors?.after;
  return typeof after === 'string' ? after.trim() : '';
}

/** A row's own id, which AiSensy pages by when it hands over no cursor. */
const idOf = (row: Record<string, unknown>): string => str(row, '_id', 'id');

export async function listAllDetailed(
  page: (cursor: PageCursor) => Promise<unknown>,
  keyOf: (row: Record<string, unknown>) => string
): Promise<ListResult> {
  const rows: Record<string, unknown>[] = [];
  const seen = new Set<string>();
  let after = '';
  for (let index = 0; index < MAX_PAGES; index += 1) {
    // Sequential on purpose: the next page is only worth asking for once this
    // one came back full, and AiSensy rate-limits the project API.
    // eslint-disable-next-line no-await-in-loop
    const payload = await page({ skip: rows.length, page: index + 1, after });
    const batch = toArray(payload);
    const fresh = batch.filter((row) => !seen.has(keyOf(row)));
    for (const row of fresh) seen.add(keyOf(row));
    rows.push(...fresh);
    const next = nextCursorOf(payload);
    if (batch.length < PAGE_SIZE) return { rows, truncated: false };
    if (fresh.length === 0) return { rows, truncated: !next || next === after };
    after = next && next !== after ? next : batch.slice(-1).map(idOf).join('');
  }
  return { rows, truncated: true };
}

async function listAll(
  page: (cursor: PageCursor) => Promise<unknown>,
  keyOf: (row: Record<string, any>) => string,
): Promise<Record<string, any>[]> {
  return (await listAllDetailed(page, keyOf)).rows;
}

const PLACEHOLDER = /\{\{\d+\}\}/;

/**
 * The sample as AiSensy checks it: the body word for word, with each `{{n}}`
 * replaced by `[its example]`. A finished sentence is refused with "Sample
 * message doesn't match with template format".
 *
 * The scenario drafts and the Templates form both carry the finished sentence,
 * which reads naturally — so each example is read back out of it by walking
 * the body's fixed text through the sample in order. An example already in
 * brackets is kept as it is. Null when the sample does not follow the body.
 */
export function bracketedSample(body: string, sample: string): string | null {
  const [head, ...rest] = body.split(PLACEHOLDER);
  if (!sample.startsWith(head)) return null;
  let cursor = head.length;
  let out = head;
  for (const [index, literal] of rest.entries()) {
    const last = index === rest.length - 1;
    const end = last ? sample.length - literal.length : sample.indexOf(literal, cursor);
    if (end < cursor || (last && !sample.endsWith(literal))) return null;
    const value = sample.slice(cursor, end);
    if (!value.trim()) return null;
    const wrapped = value.startsWith('[') && value.endsWith(']') ? value : `[${value}]`;
    out += wrapped + literal;
    cursor = end + literal.length;
  }
  return out;
}

/**
 * Submit a new WhatsApp template for approval.
 *
 * It comes back `PENDING` — Meta decides, not AiSensy, and not synchronously.
 * The console re-reads {@link listTemplates} to learn the verdict, and a
 * rejection carries `rejected_reason`.
 *
 * There is NO update endpoint for a template, so editing one means deleting it
 * and submitting a new name. The UI is create-and-replace on purpose.
 */
export async function createTemplate(input: {
  name: string;
  category: string;
  language: string;
  /** TEXT for a plain template; IMAGE / VIDEO / FILE for a media header. */
  type: string;
  body: string;
  /** The same body with sample values in place — Meta reviews against this. */
  sample: string;
  headerText?: string;
  footerText?: string;
}): Promise<{ name: string; status: string; reason: string }> {
  const sample = bracketedSample(input.body, input.sample);
  if (sample === null) {
    throw new GraphQLError(
      'The sample must be the body word for word, with each {{n}} replaced by an example value',
      { extensions: { code: 'BAD_USER_INPUT' } }
    );
  }
  const payload: Record<string, unknown> = {
    // AiSensy's own grouping label; it is required and not shown to recipients.
    label: input.name,
    name: input.name,
    category: input.category,
    language: input.language,
    type: input.type,
    text: input.body,
    sample_text: sample,
  };
  if (input.headerText) {
    payload.header_text = input.headerText;
    payload.header_type = 'TEXT';
  }
  // A media template declares its header through `type`; the asset itself is
  // supplied per send as `media: {url, filename}`, never here.
  if (input.type !== 'TEXT' && !input.headerText) payload.header_type = input.type;
  if (input.footerText) payload.footer_text = input.footerText;

  const row = (await projectRequest(TEMPLATES_PATH, payload)) as Record<string, any>;
  return {
    name: str(row, 'name', 'templateName') || input.name,
    status: str(row, 'status') || 'PENDING',
    reason: str(row, 'rejected_reason', 'rejectedReason'),
  };
}

/**
 * Bind an approved template to a campaign name.
 *
 * The campaign name is what the send transport posts, so this is the step that
 * makes a template reachable at all — seven of our approved templates have no
 * campaign and therefore cannot be sent by anything.
 *
 * AiSensy offers no update, stop or delete for campaigns, so a name chosen here
 * is permanent from the API's side.
 */
export async function createCampaign(
  templateName: string,
  campaignName: string
): Promise<{ name: string; status: string; template_name: string }> {
  const row = (await projectRequest('campaign/api', {
    template_name: templateName,
    campaign_name: campaignName,
  })) as Record<string, any>;
  return {
    name: str(row, 'name', 'campaignName') || campaignName,
    status: str(row, 'status') || 'LIVE',
    template_name: str(row, 'templateName', 'template_name') || templateName,
  };
}

/** Remove a template. WhatsApp's own policy on re-using a deleted name applies. */
export async function deleteTemplate(templateId: string): Promise<boolean> {
  await projectRequest(`${TEMPLATES_PATH}${encodeURIComponent(templateId)}`, undefined, 'DELETE');
  return true;
}

/** Highest {{n}} in the body — what "templateParams length" has to match. */
function paramCount(body: string): number {
  const numbers = [...body.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
  return numbers.length > 0 ? Math.max(...numbers) : 0;
}

/** The template AiSensy answers inside a campaign, or null when it only named it. */
function templateInside(payload?: { template?: Record<string, unknown> }): AisensyTemplate | null {
  const template = payload?.template;
  return template?.text || template?.components ? toTemplate(template) : null;
}

/** The project's campaigns, as AiSensy has them right now. */
export async function listCampaigns(account?: AisensyAccountKey): Promise<AisensyCampaign[]> {
  const rows = await listAll(
    ({ skip }) => projectRequest(CAMPAIGNS_PATH, { skip, limit: PAGE_SIZE, campaignType: 'ALL' }, undefined, account),
    (row) => str(row, '_id', 'id') || str(row, 'name', 'campaignName')
  );
  return rows.map((row) => ({
    id: str(row, '_id', 'id'),
    name: str(row, 'name', 'campaignName'),
    status: str(row, 'status', 'state'),
    template_name:
      trimmed(row.message_payload?.template?.name) || str(row, 'templateName', 'template_name', 'template'),
    type: str(row, 'type', 'campaignType'),
    media_url: trimmed(row.message_payload?.media?.url),
    media_filename: trimmed(row.message_payload?.media?.filename),
    template: templateInside(row.message_payload),
  }));
}

/**
 * One page of templates: after the last row read, or from the start. Never an
 * offset beside it: an endpoint that took both would skip rows nobody has read.
 */
export function templatesPagePath(cursor: PageCursor): string {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (cursor.after) params.set('after', cursor.after);
  return `${TEMPLATES_PATH}?${params.toString()}`;
}

/** The templates the list left out that a campaign carries, one per name and language. */
async function templatesOfCampaigns(listed: readonly AisensyTemplate[], account?: AisensyAccountKey): Promise<AisensyTemplate[]> {
  const keyOf = (template: AisensyTemplate) => `${template.name}:${template.language}`;
  const known = new Set(listed.map(keyOf));
  const found = new Map<string, AisensyTemplate>();
  // Newest first, so the first copy met of a template is the latest one.
  const campaigns = await listCampaigns(account).catch((error: unknown) => {
    // The list itself was read: it is worth having without them.
    logs.server.warn('aisensy', 'templatesOfCampaigns', { error });
    return [];
  });
  for (const { template } of campaigns) {
    if (template && !known.has(keyOf(template)) && !found.has(keyOf(template))) found.set(keyOf(template), template);
  }
  return [...found.values()];
}

/**
 * Every template AiSensy would hand over, and whether it stopped short (see
 * {@link ListResult}). When it did, the ones its campaigns carry are added: a
 * campaign's template is then always known, and with it what a message says
 * and which rate it is billed at. `truncated` stays true, because a template no
 * campaign sends may still be missing.
 */
export async function listTemplatesDetailed(account?: AisensyAccountKey): Promise<{ templates: AisensyTemplate[]; truncated: boolean }> {
  const { rows, truncated } = await listAllDetailed(
    (cursor) => projectRequest(templatesPagePath(cursor), undefined, undefined, account),
    // The same template exists once per language, so the name alone is not a row.
    (row) =>
      str(row, '_id', 'id') ||
      `${str(row, 'name', 'templateName', 'elementName')}:${str(row, 'language', 'languageCode', 'language_code')}`
  );
  const templates = rows.map(toTemplate);
  return { templates: truncated ? [...templates, ...(await templatesOfCampaigns(templates, account))] : templates, truncated };
}

/** The project's WhatsApp message templates. */
export async function listTemplates(account?: AisensyAccountKey): Promise<AisensyTemplate[]> {
  return (await listTemplatesDetailed(account)).templates;
}

function toTemplate(row: Record<string, any>): AisensyTemplate {
  const body = bodyText(row);
  // The body's own {{n}} wins over AiSensy's declared `total_parameters`:
  // that number counts the parameters in its `text`, and its `text` embeds
  // the buttons — so on a template whose link carries a {{n}} the declared
  // number is one more than `templateParams` may hold. The declared number is
  // the fallback for a row whose body could not be read.
  const declared = Number(row.total_parameters);
  const fromBody = paramCount(body);
  const declaredCount = Number.isInteger(declared) && declared > 0 ? declared : 0;
  const header = headerOf(row);
  const cta_buttons = ctaButtons(row);
  const quickReplies = arrayOf(row.quick_replies).map(trimmed).filter(Boolean);
  return {
    id: str(row, '_id', 'id'),
    name: str(row, 'name', 'templateName', 'elementName'),
    status: str(row, 'status'),
    category: str(row, 'category'),
    language: str(row, 'language', 'languageCode', 'language_code'),
    body,
    param_count: fromBody > 0 ? fromBody : declaredCount,
    ...header,
    needs_media: needsMedia(header.header_format),
    footer: trimmed(componentOf(row, 'FOOTER')?.text) || str(row, 'footerText', 'footer_text', 'footer'),
    buttons: [...cta_buttons.map((button) => button.text), ...quickReplies].filter(Boolean),
    cta_buttons,
    rejected_reason: str(row, 'rejected_reason', 'rejectedReason', 'rejection_reason'),
    quality: str(row, 'quality_score', 'qualityScore', 'quality_rating', 'quality'),
  };
}
