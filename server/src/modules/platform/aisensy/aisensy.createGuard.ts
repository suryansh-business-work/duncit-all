import { createHash, randomUUID } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { createCampaign, createTemplate, listCampaigns, listTemplates } from './aisensy.project';
import {
  AisensyCreateClaimModel,
  type AisensyCreateClaimDoc,
  type AisensyCreateKind,
} from './aisensy.createClaim.model';

/**
 * No duplicate AiSensy template or campaign, ever.
 *
 * Every create goes through {@link createOnce}:
 *  1. CLAIM the normalized name in `aisensy_create_claims` (unique index). Of
 *     two concurrent creates only one insert succeeds; the other is refused
 *     with AISENSY_CREATE_IN_PROGRESS, or gets the first result back when it is
 *     the very same create sent twice (double-click, retry, an agent calling
 *     twice) — see {@link answerHeld}.
 *  2. CHECK AiSensy's own list while holding the claim, names compared after
 *     trimming, folding case and collapsing spaces. A match is refused with
 *     DUPLICATE_AISENSY_TEMPLATE / DUPLICATE_AISENSY_CAMPAIGN naming the item.
 *     The check is only as complete as the list `aisensy.project.ts` reads.
 *  3. CREATE, then mark the claim DONE for {@link REPLAY_MS}. A failure at any
 *     step releases the claim so the next attempt can go ahead.
 */

/** Longer than a create takes; only a request that died mid-way ever waits this out. */
export const CLAIM_LEASE_MS = 5 * 60_000;
/** How long the same create sent again gets the first result back instead of an error. */
export const REPLAY_MS = 10 * 60_000;

export const DUPLICATE_TEMPLATE = 'DUPLICATE_AISENSY_TEMPLATE';
export const DUPLICATE_CAMPAIGN = 'DUPLICATE_AISENSY_CAMPAIGN';
export const CREATE_IN_PROGRESS = 'AISENSY_CREATE_IN_PROGRESS';

/** The one form two names are compared in: `  Welcome  Offer ` and `welcome offer` are the same name. */
export const normalizeName = (value: unknown): string =>
  String(value ?? '')
    .trim()
    .replaceAll(/\s+/g, ' ')
    .toLowerCase();

const fingerprintOf = (request: Record<string, unknown>): string =>
  createHash('sha256').update(JSON.stringify(request)).digest('hex');

interface ExistingItem {
  name: string;
  status: string;
  /** The template a campaign is bound to; empty for a template. */
  template_name: string;
}

interface CreateSpec<T> {
  kind: AisensyCreateKind;
  /** The name as the caller typed it, for messages. */
  name: string;
  fingerprint: string;
  findExisting: (key: string) => Promise<ExistingItem | null>;
  create: () => Promise<T>;
  /** The status a just-created item answered with, for the duplicate message. */
  statusOf: (result: T) => string;
}

const KIND_LABEL: Record<AisensyCreateKind, string> = { template: 'A WhatsApp template', campaign: 'An AiSensy campaign' };

function duplicateError(kind: AisensyCreateKind, item: ExistingItem): GraphQLError {
  const bound = item.template_name ? `, template "${item.template_name}"` : '';
  return new GraphQLError(
    `${KIND_LABEL[kind]} named "${item.name}" already exists at AiSensy (status ${item.status || 'unknown'}${bound}). Choose a different name.`,
    { extensions: { code: kind === 'template' ? DUPLICATE_TEMPLATE : DUPLICATE_CAMPAIGN, existing: { kind, ...item } } }
  );
}

const inProgressError = (kind: AisensyCreateKind, name: string) =>
  new GraphQLError(
    `${KIND_LABEL[kind]} named "${name}" is being created by another request right now. Wait a moment and refresh the list before trying again.`,
    { extensions: { code: CREATE_IN_PROGRESS, existing: { kind, name } } }
  );

type Claim = { token: string; held: null } | { token: null; held: AisensyCreateClaimDoc | null };

/** Take the name, or say who holds it. An expired claim (a crashed request) is taken over. */
async function takeClaim(kind: AisensyCreateKind, key: string, fingerprint: string): Promise<Claim> {
  const token = randomUUID();
  const now = Date.now();
  const fresh = { fingerprint, token, state: 'PENDING', result: null, expires_at: new Date(now + CLAIM_LEASE_MS) };
  try {
    await AisensyCreateClaimModel.create({ kind, key, ...fresh });
    return { token, held: null };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
  }
  // Atomic: of two requests taking over the same expired claim, only the first still matches.
  const takenOver = await AisensyCreateClaimModel.findOneAndUpdate(
    { kind, key, expires_at: { $lte: new Date(now) } },
    { $set: fresh },
    { new: true }
  ).lean();
  if (takenOver) return { token, held: null };
  const held = await AisensyCreateClaimModel.findOne({ kind, key }).lean<AisensyCreateClaimDoc>();
  return { token: null, held };
}

/** Somebody else holds the name: the same create finished gets its result, anything else is refused. */
function answerHeld<T>(spec: CreateSpec<T>, held: AisensyCreateClaimDoc | null): T {
  if (held?.state !== 'DONE') throw inProgressError(spec.kind, spec.name);
  if (held.fingerprint === spec.fingerprint) return held.result as T;
  throw duplicateError(spec.kind, {
    name: spec.name,
    status: spec.statusOf(held.result as T),
    template_name: '',
  });
}

/** Release only our own claim. A failed release is logged; the lease frees it anyway. */
async function release(kind: AisensyCreateKind, token: string): Promise<void> {
  try {
    await AisensyCreateClaimModel.deleteOne({ kind, token });
  } catch (error) {
    logs.server.warn('aisensy', 'createClaim', { error, kind, msg: 'claim not released; its lease will free it' });
  }
}

/** The item exists now: keep the claim for the replay window. Logged, never thrown — the create already happened. */
async function markDone(kind: AisensyCreateKind, token: string, result: unknown): Promise<void> {
  try {
    await AisensyCreateClaimModel.updateOne(
      { kind, token },
      { $set: { state: 'DONE', result, expires_at: new Date(Date.now() + REPLAY_MS) } }
    );
  } catch (error) {
    logs.server.warn('aisensy', 'createClaim', { error, kind, msg: 'claim not marked done; AiSensy’s list still refuses a duplicate' });
  }
}

async function createOnce<T>(spec: CreateSpec<T>): Promise<T> {
  const key = normalizeName(spec.name);
  const claim = await takeClaim(spec.kind, key, spec.fingerprint);
  if (claim.token === null) return answerHeld(spec, claim.held);
  let result: T;
  try {
    const existing = await spec.findExisting(key);
    if (existing) throw duplicateError(spec.kind, existing);
    result = await spec.create();
  } catch (error) {
    await release(spec.kind, claim.token);
    throw error;
  }
  await markDone(spec.kind, claim.token, result);
  return result;
}

export type TemplateCreateInput = Parameters<typeof createTemplate>[0];

/** {@link createTemplate}, refused when the name is taken at AiSensy (any language) or being created. */
export function createTemplateOnce(input: TemplateCreateInput): ReturnType<typeof createTemplate> {
  return createOnce({
    kind: 'template',
    name: input.name,
    fingerprint: fingerprintOf({
      name: normalizeName(input.name),
      category: input.category,
      language: input.language,
      type: input.type,
      body: input.body,
      sample: input.sample,
      header: input.headerText ?? '',
      footer: input.footerText ?? '',
    }),
    findExisting: async (key) => {
      const found = (await listTemplates()).find((row) => normalizeName(row.name) === key);
      return found ? { name: found.name, status: found.status, template_name: '' } : null;
    },
    create: () => createTemplate(input),
    statusOf: (result) => result.status,
  });
}

/** {@link createCampaign}, refused when the campaign name is taken at AiSensy or being created. */
export function createCampaignOnce(templateName: string, campaignName: string): ReturnType<typeof createCampaign> {
  return createOnce({
    kind: 'campaign',
    name: campaignName,
    fingerprint: fingerprintOf({ template: normalizeName(templateName), campaign: normalizeName(campaignName) }),
    findExisting: async (key) => {
      const found = (await listCampaigns()).find((row) => normalizeName(row.name) === key);
      return found ? { name: found.name, status: found.status, template_name: found.template_name } : null;
    },
    create: () => createCampaign(templateName, campaignName),
    statusOf: (result) => result.status,
  });
}
