import type { TableEntityConfig } from '@utils/table-query';

/** What Followers' tables can be asked for and what a file of followers may hold. Data only, so the MCP docs read the same. */
export const FOLLOWER_FILE_LIMITS = { rows: 20_000, username: 100, name: 200, fileName: 200 } as const;

export const FOLLOWER_TABLE: TableEntityConfig = {
  searchFields: ['username', 'name'],
  sortFields: {
    name: 'name',
    username: 'username_key',
    followers_count: 'followers_count',
    followed_at: 'followed_at',
    first_seen_at: 'first_seen_at',
    last_messaged_at: 'last_messaged_at',
    messages_sent: 'messages_sent',
  },
  filterFields: {
    platform: { type: 'enum' },
    account_id: { type: 'enum' },
    state: { type: 'enum' },
    sources: { type: 'enum' },
    verified: { type: 'boolean' },
    do_not_message: { type: 'boolean' },
    followers_count: { type: 'number' },
    messages_sent: { type: 'number' },
    followed_at: { type: 'date' },
    first_seen_at: { type: 'date' },
    last_messaged_at: { type: 'date' },
  },
  defaultSort: { first_seen_at: -1 },
};

export const MESSAGE_TABLE: TableEntityConfig = {
  searchFields: ['username', 'name', 'text', 'by_name', 'error'],
  sortFields: { created_at: 'created_at', finished_at: 'finished_at', due_at: 'due_at' },
  filterFields: {
    platform: { type: 'enum' },
    account_id: { type: 'enum' },
    follower_id: { type: 'string' },
    batch_id: { type: 'string' },
    way: { type: 'enum' },
    status: { type: 'enum' },
    reason: { type: 'enum' },
    created_at: { type: 'date' },
    finished_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

export const READ_TABLE: TableEntityConfig = {
  searchFields: ['account_name', 'by_name', 'file_name', 'error'],
  sortFields: { started_at: 'started_at', found: 'found', added: 'added', left: 'left' },
  filterFields: {
    platform: { type: 'enum' },
    account_id: { type: 'enum' },
    source: { type: 'enum' },
    status: { type: 'enum' },
    started_at: { type: 'date' },
  },
  defaultSort: { started_at: -1 },
};
