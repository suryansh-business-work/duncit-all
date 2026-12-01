import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { z } from 'zod';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { ASK_DUNCIT_ROLE_KEYS, ASK_DUNCIT_SURFACES, type AskDuncitRoleKey, type AskDuncitSurface } from '../askDuncit.constants';
import { recordAudit, type AuditActor } from '../audit/askDuncitAudit.service';
import { AskDuncitContextBlockModel, type IAskDuncitContextBlock } from './askDuncitContextBlock.model';

/** The operators' custom context: written in the AI portal, chosen per turn here. */

export const CONTEXT_ENTITY_TYPES = ['POD', 'CLUB', 'VENUE', 'PROFILE', 'WALLET'] as const;

const instant = z.string().datetime({ offset: true, message: 'Not a date and time' }).nullable();

const blockInput = z
  .object({
    title: z.string().trim().min(3, 'The title needs at least 3 characters').max(120),
    body: z.string().trim().min(10, 'Write at least 10 characters').max(4000),
    enabled: z.boolean(),
    priority: z.number().int().min(0).max(100),
    audience_roles: z.array(z.enum(ASK_DUNCIT_ROLE_KEYS)).max(ASK_DUNCIT_ROLE_KEYS.length),
    user_ids: z.array(z.string().regex(/^[a-f0-9]{24}$/i, 'Not an account id')).max(200),
    surfaces: z.array(z.enum(ASK_DUNCIT_SURFACES)).max(ASK_DUNCIT_SURFACES.length),
    entity_types: z.array(z.enum(CONTEXT_ENTITY_TYPES)).max(CONTEXT_ENTITY_TYPES.length),
    starts_at: instant,
    ends_at: instant,
  })
  .partial()
  .strict();

export type ContextBlockInput = z.input<typeof blockInput>;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

function parse(input: unknown) {
  const parsed = blockInput.safeParse(input);
  if (!parsed.success) throw badInput(parsed.error.issues.map((issue) => issue.message).join('; '));
  const { starts_at, ends_at, ...rest } = parsed.data;
  const date = (value: string | null | undefined) => (value ? new Date(value) : null);
  return {
    ...rest,
    ...(starts_at === undefined ? {} : { starts_at: date(starts_at) }),
    ...(ends_at === undefined ? {} : { ends_at: date(ends_at) }),
  };
}

function assertDates(block: Pick<IAskDuncitContextBlock, 'starts_at' | 'ends_at'>): void {
  if (block.starts_at && block.ends_at && block.ends_at <= block.starts_at) throw badInput('The end must come after the start');
}

const TABLE: TableEntityConfig = {
  searchFields: ['title', 'body'],
  sortFields: { title: 'title', priority: 'priority', used: 'used', updated_at: 'updated_at' },
  filterFields: { enabled: { type: 'boolean' }, updated_at: { type: 'date' } },
  defaultSort: { priority: -1 },
};

export interface BlockAudience {
  role: AskDuncitRoleKey;
  userId: string;
  surface: AskDuncitSurface;
  entityType: string;
}

/** Whether one block applies to this person, here and now. Pure. */
export function blockApplies(block: IAskDuncitContextBlock, who: BlockAudience, now = new Date()): boolean {
  if (!block.enabled) return false;
  if (block.starts_at && block.starts_at > now) return false;
  if (block.ends_at && block.ends_at <= now) return false;
  const inList = <T>(list: readonly T[] | undefined, value: T) => !list?.length || list.includes(value);
  return (
    inList(block.audience_roles, who.role) &&
    inList(block.user_ids, who.userId) &&
    inList(block.surfaces, who.surface) &&
    inList(block.entity_types, who.entityType)
  );
}

export const askDuncitContextBlocks = {
  table: (query: TableQueryInput | null | undefined) => runTableQuery<IAskDuncitContextBlock>(AskDuncitContextBlockModel, {}, query, TABLE),

  async get(id: string): Promise<IAskDuncitContextBlock | null> {
    return Types.ObjectId.isValid(id) ? await AskDuncitContextBlockModel.findById(id).lean<IAskDuncitContextBlock>() : null;
  },

  /** The blocks for this turn, most important first. */
  async forTurn(who: BlockAudience): Promise<IAskDuncitContextBlock[]> {
    const rows = await AskDuncitContextBlockModel.find({ enabled: true }).sort({ priority: -1, updated_at: -1 }).limit(200).lean<IAskDuncitContextBlock[]>();
    return rows.filter((block) => blockApplies(block, who));
  },

  async noteUsed(ids: readonly Types.ObjectId[]): Promise<void> {
    if (ids.length) await AskDuncitContextBlockModel.updateMany({ _id: { $in: ids } }, { $inc: { used: 1 } }, { timestamps: false });
  },

  async create(input: ContextBlockInput, actor: AuditActor): Promise<IAskDuncitContextBlock> {
    const data = parse(input);
    if (!data.title || !data.body) throw badInput('A title and the text are required');
    assertDates({ starts_at: data.starts_at ?? null, ends_at: data.ends_at ?? null });
    const doc = await AskDuncitContextBlockModel.create({ ...data, created_by: actor.user_id, updated_by: actor.user_id });
    await recordAudit({ type: 'CONTEXT_CHANGED', actor, detail: { op: 'CREATE', id: String(doc._id), title: doc.title, body: doc.body } });
    return doc.toObject();
  },

  async update(id: string, input: ContextBlockInput, actor: AuditActor): Promise<IAskDuncitContextBlock> {
    const data = parse(input);
    const before = await this.get(id);
    if (!before) throw new GraphQLError('Context not found', { extensions: { code: 'NOT_FOUND' } });
    assertDates({ ...before, ...data });
    const doc = await AskDuncitContextBlockModel.findByIdAndUpdate(id, { $set: { ...data, updated_by: actor.user_id } }, { new: true })
      .lean<IAskDuncitContextBlock>()
      .orFail();
    await recordAudit({
      type: 'CONTEXT_CHANGED',
      actor,
      detail: { op: 'UPDATE', id, title: doc.title, changed: Object.keys(data), before_body: before.body, after_body: doc.body },
    });
    return doc;
  },

  async remove(id: string, actor: AuditActor): Promise<boolean> {
    const doc = Types.ObjectId.isValid(id) ? await AskDuncitContextBlockModel.findByIdAndDelete(id).lean<IAskDuncitContextBlock>() : null;
    if (!doc) throw new GraphQLError('Context not found', { extensions: { code: 'NOT_FOUND' } });
    await recordAudit({ type: 'CONTEXT_CHANGED', actor, detail: { op: 'DELETE', id, title: doc.title, body: doc.body } });
    return true;
  },
};
