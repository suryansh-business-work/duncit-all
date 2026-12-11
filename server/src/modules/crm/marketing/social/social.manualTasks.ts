import { GraphQLError } from 'graphql';
import { isValidObjectId } from 'mongoose';
import { z } from 'zod';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { memberNames } from './social.chat.clicks';
import { MANUAL_TASK_ACTIONS, SocialManualTaskModel, type ManualTaskStatus, type SocialManualTaskDoc } from './social.manualTask.model';
import { SocialAccountModel } from './social.model';

/**
 * Social Accounts › Tasks: what has to be done by hand in the Instagram app
 * (Highlights have no API), written down, done on the phone and marked done
 * or skipped. Every check is here; the task form carries the same bounds.
 */
export const MANUAL_TASK_LIMITS = { highlight: 50, permalink: 500, instructions: 1000, note: 500 } as const;
const HIGHLIGHT_ACTIONS = new Set(['ADD_TO_HIGHLIGHT', 'CREATE_HIGHLIGHT', 'CHANGE_HIGHLIGHT_COVER']);
const INSTAGRAM_HOSTS = new Set(['instagram.com', 'www.instagram.com']);

/** Only a link to Instagram itself: the page renders it as a link. */
export function isInstagramLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && INSTAGRAM_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

/** Optional text: absent or null reads as empty. */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => value ?? '');

export const manualTaskInput = z
  .object({
    account_id: z.string().trim().min(1),
    action: z.enum(MANUAL_TASK_ACTIONS),
    highlight: text(MANUAL_TASK_LIMITS.highlight),
    permalink: text(MANUAL_TASK_LIMITS.permalink),
    instructions: text(MANUAL_TASK_LIMITS.instructions),
  })
  .strict();

const TASK_TABLE: TableEntityConfig = {
  searchFields: ['highlight', 'instructions', 'note'],
  sortFields: { created_at: 'created_at', closed_at: 'closed_at' },
  filterFields: { status: { type: 'enum' }, action: { type: 'enum' }, account_id: { type: 'enum' } },
  defaultSort: { created_at: -1 },
};

function badInput(message: string): never {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
}

function notFound(): never {
  throw new GraphQLError('Task not found', { extensions: { code: 'NOT_FOUND' } });
}

async function validated(input: unknown) {
  const parsed = manualTaskInput.safeParse(input);
  if (!parsed.success) badInput(parsed.error.issues.map((issue) => `${issue.path.join('.') || 'task'}: ${issue.message}`).join('; '));
  const task = parsed.data;
  if (HIGHLIGHT_ACTIONS.has(task.action) && !task.highlight) badInput('highlight: name the Highlight');
  if (!task.instructions && task.action === 'OTHER') badInput('instructions: say what has to be done');
  if (task.permalink && !isInstagramLink(task.permalink)) badInput('permalink: paste a link to the story or post on instagram.com');
  const account = isValidObjectId(task.account_id) ? await SocialAccountModel.exists({ _id: task.account_id, platform: 'INSTAGRAM' }) : null;
  if (!account) badInput('account_id: pick one of the connected Instagram accounts');
  return task;
}

const iso = (value: Date | null | undefined) => value?.toISOString() ?? null;

/** Each task with its account's name and the names of who wrote and closed it — two reads for the page. */
async function published(docs: readonly SocialManualTaskDoc[]) {
  const accountIds = [...new Set(docs.map((doc) => doc.account_id))];
  const userIds = [...new Set(docs.flatMap((doc) => [doc.created_by, doc.closed_by ?? ''].filter(isValidObjectId)))];
  const [accounts, people] = await Promise.all([SocialAccountModel.find({ _id: { $in: accountIds } }).select('name').lean(), memberNames(userIds)]);
  const names = new Map(accounts.map((account) => [String(account._id), account.name]));
  return docs.map((doc) => ({
    id: String(doc._id),
    account_id: doc.account_id,
    account_name: names.get(doc.account_id) ?? '',
    action: doc.action,
    highlight: doc.highlight,
    permalink: doc.permalink,
    instructions: doc.instructions,
    status: doc.status,
    created_by_name: people.get(doc.created_by) ?? '',
    created_at: iso(doc.created_at),
    closed_by_name: doc.closed_by ? (people.get(doc.closed_by) ?? '') : '',
    closed_at: iso(doc.closed_at),
    note: doc.note,
  }));
}

async function loadTask(id: string): Promise<SocialManualTaskDoc> {
  const doc = isValidObjectId(id) ? await SocialManualTaskModel.findById(id).lean<SocialManualTaskDoc>() : null;
  return doc ?? notFound();
}

async function one(id: string) {
  const [task] = await published([await loadTask(id)]);
  return task;
}

export const manualTasks = {
  async table(input: TableQueryInput | null | undefined) {
    const { docs, total, page, page_size } = await runTableQuery<SocialManualTaskDoc>(SocialManualTaskModel, {}, input, TASK_TABLE);
    return { rows: await published(docs), total, page, page_size };
  },

  async create(input: unknown, userId: string) {
    const task = await validated(input);
    const doc = await SocialManualTaskModel.create({ ...task, created_by: userId });
    return one(String(doc._id));
  },

  /** Done or skipped closes it with who, when and the note; OPEN reopens it and clears them. */
  async setStatus(id: string, status: ManualTaskStatus, note: string | null | undefined, userId: string) {
    await loadTask(id);
    const text = (note ?? '').trim();
    if (text.length > MANUAL_TASK_LIMITS.note) badInput(`note: keep it to ${MANUAL_TASK_LIMITS.note} characters`);
    const closing = status !== 'OPEN';
    await SocialManualTaskModel.updateOne(
      { _id: id },
      { $set: { status, note: closing ? text : '', closed_by: closing ? userId : null, closed_at: closing ? new Date() : null } }
    );
    return one(id);
  },

  async remove(id: string): Promise<boolean> {
    await loadTask(id);
    await SocialManualTaskModel.deleteOne({ _id: id });
    return true;
  },
};
