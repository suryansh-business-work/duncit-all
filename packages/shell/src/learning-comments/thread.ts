import { TOP_LEVEL, type LearningCommentItem, type LearningCommentPage } from './types';

/** One list of comments: the top level, or the replies under one comment. */
export interface Branch {
  ids: string[];
  /** The last page read. */
  page: number;
  hasMore: boolean;
  total: number;
  /** The first page: reading it, read, or refused. */
  status: 'loading' | 'ready' | 'error';
  /** The pages after the first. */
  more: 'idle' | 'loading' | 'error';
}

/** Every comment read so far, the branches they sit in, and which reply lists are open. */
export interface ThreadState {
  byId: Record<string, LearningCommentItem>;
  branches: Record<string, Branch>;
  open: Record<string, boolean>;
}

export type ThreadAction =
  | { type: 'reset' }
  | { type: 'loading'; key: string; page: number }
  | { type: 'loaded'; key: string; result: LearningCommentPage }
  | { type: 'failed'; key: string; page: number }
  | { type: 'patch'; id: string; patch: Partial<LearningCommentItem> }
  | { type: 'added'; item: LearningCommentItem; placement: 'start' | 'end' }
  | { type: 'dropped'; id: string }
  | { type: 'open'; keys: string[]; open: boolean };

export const emptyThread = (): ThreadState => ({ byId: {}, branches: {}, open: {} });

const blankBranch = (): Branch => ({ ids: [], page: 0, hasMore: false, total: 0, status: 'loading', more: 'idle' });

const keyOf = (item: Pick<LearningCommentItem, 'parent_id'>) => item.parent_id ?? TOP_LEVEL;

/** `ids` with `added` after them, each id once. */
const withIds = (ids: readonly string[], added: readonly string[]) => [...ids, ...added.filter((id) => !ids.includes(id))];

function load(state: ThreadState, key: string, page: number): ThreadState {
  const branch = state.branches[key] ?? blankBranch();
  const next: Branch = page === 1 ? { ...branch, status: 'loading' } : { ...branch, more: 'loading' };
  return { ...state, branches: { ...state.branches, [key]: next } };
}

function fail(state: ThreadState, key: string, page: number): ThreadState {
  const branch = state.branches[key] ?? blankBranch();
  const next: Branch = page === 1 ? { ...branch, status: 'error' } : { ...branch, more: 'error' };
  return { ...state, branches: { ...state.branches, [key]: next } };
}

function receive(state: ThreadState, key: string, result: LearningCommentPage): ThreadState {
  const previous = state.branches[key] ?? blankBranch();
  const incoming = result.rows.map((row) => row.id);
  const ids = result.page === 1 ? incoming : withIds(previous.ids, incoming);
  const branch: Branch = { ids, page: result.page, hasMore: result.has_more, total: result.total, status: 'ready', more: 'idle' };
  const byId = { ...state.byId };
  for (const row of result.rows) byId[row.id] = row;
  return { ...state, byId, branches: { ...state.branches, [key]: branch } };
}

function patchComment(state: ThreadState, id: string, patch: Partial<LearningCommentItem>): ThreadState {
  const current = state.byId[id];
  return current ? { ...state, byId: { ...state.byId, [id]: { ...current, ...patch } } } : state;
}

function add(state: ThreadState, item: LearningCommentItem, placement: 'start' | 'end'): ThreadState {
  const key = keyOf(item);
  const branch = state.branches[key];
  const byId = { ...state.byId, [item.id]: item };
  const parent = byId[key];
  if (parent) byId[key] = { ...parent, reply_count: parent.reply_count + 1 };
  if (!branch) return { ...state, byId, open: { ...state.open, [key]: true } };
  const ids = placement === 'start' ? [item.id, ...branch.ids.filter((id) => id !== item.id)] : withIds(branch.ids, [item.id]);
  return {
    byId,
    branches: { ...state.branches, [key]: { ...branch, ids, total: branch.total + 1 } },
    open: { ...state.open, [key]: true },
  };
}

function drop(state: ThreadState, id: string): ThreadState {
  const item = state.byId[id];
  if (!item) return state;
  const key = keyOf(item);
  const branch = state.branches[key];
  const byId = { ...state.byId };
  delete byId[id];
  const parent = byId[key];
  if (parent) byId[key] = { ...parent, reply_count: Math.max(0, parent.reply_count - 1) };
  const branches = branch
    ? { ...state.branches, [key]: { ...branch, ids: branch.ids.filter((other) => other !== id), total: Math.max(0, branch.total - 1) } }
    : state.branches;
  return { ...state, byId, branches };
}

/** The thread's one state machine: every read, write and rollback goes through here. */
export function threadReducer(state: ThreadState, action: ThreadAction): ThreadState {
  switch (action.type) {
    case 'reset':
      return emptyThread();
    case 'loading':
      return load(state, action.key, action.page);
    case 'loaded':
      return receive(state, action.key, action.result);
    case 'failed':
      return fail(state, action.key, action.page);
    case 'patch':
      return patchComment(state, action.id, action.patch);
    case 'added':
      return add(state, action.item, action.placement);
    case 'dropped':
      return drop(state, action.id);
    case 'open':
      return { ...state, open: { ...state.open, ...Object.fromEntries(action.keys.map((key) => [key, action.open])) } };
  }
}

/** The comments of one branch, in order. */
export const commentsOf = (state: ThreadState, key: string): LearningCommentItem[] =>
  (state.branches[key]?.ids ?? []).map((id) => state.byId[id]);
