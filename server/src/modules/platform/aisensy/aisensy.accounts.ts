import { GraphQLError } from 'graphql';
import { getRuntimeEnvValue } from '@config/runtimeEnv';
import { isWhatsappDestination } from '@utils/phone';
import { openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import { AisensyAccountModel, type AisensyAccountDoc } from './aisensy.accounts.model';

/**
 * The AiSensy WhatsApp numbers Duncit can send from and run bots on.
 *
 * `default` is the AiSensy entry in Tech › Environment and is always listed, so a
 * caller that never names a number keeps sending exactly as before. Every other
 * number is an {@link AisensyAccountModel} row added in the Agents portal.
 */
export const DEFAULT_AISENSY_ACCOUNT = 'default';
export const AISENSY_ACCOUNT_LIMIT = 10;

/** AiSensy project ids are Mongo-style 24-hex — the dashboard URL's id, never the name. */
export const AISENSY_PROJECT_ID_RE = /^[\da-f]{24}$/i;
const KEY_RE = /^[a-z\d][a-z\d-]{1,38}[a-z\d]$/;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const notFound = () => new GraphQLError('That AiSensy number does not exist', { extensions: { code: 'NOT_FOUND' } });
const trimmed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** What a send or a Project API call needs for one number. Server-only: it holds keys. */
export interface AisensyCredentials {
  account: string;
  apiKey: string;
  projectId: string;
  projectKey: string;
}

/** The public face of a number: never a key, only whether each one is set. */
export interface AisensyAccountView {
  key: string;
  label: string;
  phone: string;
  project_id: string;
  has_api_key: boolean;
  has_project_key: boolean;
  is_default: boolean;
  updated_at: string | null;
}

export const isDefaultAccount = (key: string | null | undefined): boolean => !key || key === DEFAULT_AISENSY_ACCOUNT;

async function rowOrThrow(key: string): Promise<AisensyAccountDoc> {
  const row = await AisensyAccountModel.findOne({ key }).lean<AisensyAccountDoc>();
  if (!row) throw notFound();
  return row;
}

/** The keys for one number: Tech › Environment for `default`, the sealed row otherwise. */
export async function aisensyCredentials(account?: string | null): Promise<AisensyCredentials> {
  if (isDefaultAccount(account)) {
    const [apiKey, projectId, projectKey] = await Promise.all([
      getRuntimeEnvValue('AISENSY_API_KEY'),
      getRuntimeEnvValue('AISENSY_PROJECT_ID'),
      getRuntimeEnvValue('AISENSY_PROJECT_API_KEY'),
    ]);
    return { account: DEFAULT_AISENSY_ACCOUNT, apiKey: trimmed(apiKey), projectId: trimmed(projectId), projectKey: trimmed(projectKey) };
  }
  const row = await rowOrThrow(String(account));
  return { account: row.key, apiKey: openToken(row.api_key), projectId: row.project_id, projectKey: openToken(row.project_api_key) };
}

/** The Tech-portal number. Its phone is not stored: "Check number" reads it from AiSensy. */
async function defaultView(): Promise<AisensyAccountView> {
  const credentials = await aisensyCredentials();
  return {
    key: DEFAULT_AISENSY_ACCOUNT,
    label: 'Main number (Tech portal)',
    phone: '',
    project_id: credentials.projectId,
    has_api_key: Boolean(credentials.apiKey),
    has_project_key: Boolean(credentials.projectKey),
    is_default: true,
    updated_at: null,
  };
}

const toView = (row: AisensyAccountDoc): AisensyAccountView => ({
  key: row.key,
  label: row.label,
  phone: row.phone,
  project_id: row.project_id,
  has_api_key: Boolean(row.api_key),
  has_project_key: Boolean(row.project_api_key),
  is_default: false,
  updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null,
});

export async function listAisensyAccounts(): Promise<AisensyAccountView[]> {
  const rows = await AisensyAccountModel.find().sort({ created_at: 1 }).lean<AisensyAccountDoc[]>();
  return [await defaultView(), ...rows.map(toView)];
}

export async function aisensyAccountExists(key: string): Promise<boolean> {
  return isDefaultAccount(key) || (await AisensyAccountModel.exists({ key })) !== null;
}

export interface SaveAisensyAccountInput {
  key?: string | null;
  label: string;
  phone?: string | null;
  project_id?: string | null;
  /** A blank key keeps the stored one; only a person sets keys (the resolver drops them for MCP). */
  project_api_key?: string | null;
  api_key?: string | null;
}

function checked(input: SaveAisensyAccountInput) {
  const label = trimmed(input.label).slice(0, 60);
  if (!label) throw badInput('Give the number a name');
  const phone = trimmed(input.phone).replace(/^\+/, '');
  if (phone && !isWhatsappDestination(phone)) throw badInput('Enter the WhatsApp number as digits with its country code');
  const projectId = trimmed(input.project_id);
  if (projectId && !AISENSY_PROJECT_ID_RE.test(projectId)) {
    throw badInput('The Project ID is the 24-character id from your AiSensy dashboard URL, not the project name');
  }
  return { label, phone, project_id: projectId };
}

function keyFor(label: string): string {
  // Words joined by single dashes: no leading or trailing dash, and no backtracking regex to strip one.
  const slug = label.toLowerCase().split(/[^a-z\d]+/).filter(Boolean).join('-').slice(0, 30);
  return `${slug.length >= 3 ? slug : 'number'}-${Date.now().toString(36).slice(-6)}`;
}

/** Create a number, or update one: the Tech-portal number is edited in the Tech portal, never here. */
export async function saveAisensyAccount(input: SaveAisensyAccountInput, actor: string): Promise<AisensyAccountView> {
  if (input.key && isDefaultAccount(input.key)) throw badInput('Change the main number in Tech › Environment › AiSensy');
  const fields = checked(input);
  const keys: Record<string, string> = {};
  if (trimmed(input.project_api_key)) keys.project_api_key = sealToken(trimmed(input.project_api_key));
  if (trimmed(input.api_key)) keys.api_key = sealToken(trimmed(input.api_key));
  if (input.key) {
    const row = await AisensyAccountModel.findOneAndUpdate(
      { key: input.key },
      { $set: { ...fields, ...keys, updated_by: actor } },
      { new: true }
    ).lean<AisensyAccountDoc>();
    if (!row) throw notFound();
    return toView(row);
  }
  if ((await AisensyAccountModel.countDocuments()) >= AISENSY_ACCOUNT_LIMIT) {
    throw badInput(`Up to ${AISENSY_ACCOUNT_LIMIT} extra AiSensy numbers can be added`);
  }
  const key = keyFor(fields.label);
  if (!KEY_RE.test(key)) throw badInput('Give the number a name with letters or digits');
  const row = await AisensyAccountModel.create({ ...fields, ...keys, key, created_by: actor, updated_by: actor });
  return toView(row.toObject() as AisensyAccountDoc);
}

/** Keep the number AiSensy reports on the row, so the list shows it without asking AiSensy again. */
export async function notePhone(key: string, phone: string): Promise<void> {
  const digits = phone.replaceAll(/\D/g, '');
  if (isDefaultAccount(key) || !isWhatsappDestination(digits)) return;
  await AisensyAccountModel.updateOne({ key }, { $set: { phone: digits } });
}

export async function removeAisensyAccount(key: string): Promise<boolean> {
  if (isDefaultAccount(key)) throw badInput('The main number is the Tech portal AiSensy entry and cannot be removed here');
  const { deletedCount } = await AisensyAccountModel.deleteOne({ key });
  if (!deletedCount) throw notFound();
  return true;
}
