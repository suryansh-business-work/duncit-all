import type { DuncitColumn } from '@duncit/table';
import { StatusChip } from '@duncit/ui';
import type { Translate } from '@duncit/shell';
import { PlatformCell } from '../social-accounts-page/SocialCells';
import { PLATFORMS, PLATFORM_LABEL, SENTIMENT_LABEL, enumOptions } from '../social-accounts-page/copy';
import type { SocialPlatform, SocialSentiment } from '../social-accounts-page/queries';
import { AutomationCell, SentimentCell } from './CommentOutcome';
import { AUTOMATION_STATES, REMOVED_LABEL, STATE_FILTER_LABEL, automationLabel } from './comment-copy';
import type { SocialCommentAutomation, SocialCommentRemoval } from './comments.queries';
import { INBOX_STATUSES, INBOX_STATUS_COLORS, INBOX_STATUS_LABEL } from './copy';
import type { InboxAccount, SocialInboxStatus } from './queries';

/**
 * The columns every Inbox queue shares — comments and the All tab — so the
 * two read the same and are written once. `filterable: false` is for
 * the All tab, whose mix of rows has no common filters.
 */
interface KitOptions {
  filterable?: boolean;
}

const SENTIMENTS: readonly SocialSentiment[] = ['NEGATIVE', 'NEUTRAL', 'POSITIVE'];

export function networkColumn<T extends { platform: SocialPlatform }>(
  t: Translate,
  platforms: readonly SocialPlatform[] = PLATFORMS,
  { filterable = true }: KitOptions = {}
): DuncitColumn<T> {
  return {
    field: 'platform',
    headerName: t('marketing.inbox.colNetwork'),
    type: filterable ? 'enum' : 'text',
    width: 150,
    sortable: false,
    filterable,
    options: enumOptions(platforms, PLATFORM_LABEL, t),
    cellRenderer: (row) => <PlatformCell platform={row.platform} label={t(PLATFORM_LABEL[row.platform])} />,
    valueGetter: (row) => t(PLATFORM_LABEL[row.platform]),
  };
}

export function accountColumn<T extends { account_name: string }>(accounts: readonly InboxAccount[], t: Translate): DuncitColumn<T> {
  return {
    field: 'account_id',
    headerName: t('marketing.inbox.colAccount'),
    type: 'enum',
    minWidth: 160,
    sortable: false,
    options: accounts.map((account) => ({ value: account.id, label: account.name })),
    valueGetter: (row) => row.account_name,
  };
}

/** How the AI read it, with why it flagged it under it. */
export function sentimentColumn<T extends { ai_sentiment: SocialSentiment | null; ai_reason: string | null }>(t: Translate, { filterable = true }: KitOptions = {}): DuncitColumn<T> {
  return {
    field: 'ai_sentiment',
    headerName: t('marketing.comments.colSentiment'),
    type: filterable ? 'enum' : 'text',
    width: 190,
    sortable: false,
    filterable,
    options: enumOptions(SENTIMENTS, SENTIMENT_LABEL, t),
    cellRenderer: (row) => <SentimentCell sentiment={row.ai_sentiment} reason={row.ai_reason} t={t} />,
    valueGetter: (row) => (row.ai_sentiment ? t(SENTIMENT_LABEL[row.ai_sentiment]) : t('marketing.comments.notRead')),
  };
}

/** What the automation did with a comment, and why. */
export function automationColumn<T extends { automation: SocialCommentAutomation | null }>(t: Translate, { filterable = true }: KitOptions = {}): DuncitColumn<T> {
  return {
    field: 'automation_state',
    headerName: t('marketing.comments.colAction'),
    type: filterable ? 'enum' : 'text',
    width: 200,
    sortable: false,
    filterable,
    options: enumOptions(AUTOMATION_STATES, STATE_FILTER_LABEL, t),
    cellRenderer: (row) => <AutomationCell automation={row.automation} t={t} />,
    valueGetter: (row) => (row.automation ? t(automationLabel(row.automation)) : ''),
  };
}

/** Where it stands, or that it was taken down, which outlasts any status. */
const statusText = (row: { status: SocialInboxStatus; removed_how?: SocialCommentRemoval | null }, t: Translate): string =>
  t(row.removed_how ? REMOVED_LABEL[row.removed_how] : INBOX_STATUS_LABEL[row.status]);

export function statusColumn<T extends { status: SocialInboxStatus; removed_how?: SocialCommentRemoval | null }>(t: Translate, { filterable = true }: KitOptions = {}): DuncitColumn<T> {
  return {
    field: 'status',
    headerName: t('marketing.inbox.colStatus'),
    type: filterable ? 'enum' : 'text',
    width: 130,
    sortable: false,
    filterable,
    options: enumOptions(INBOX_STATUSES, INBOX_STATUS_LABEL, t),
    cellRenderer: (row) => <StatusChip status={row.status} colorMap={INBOX_STATUS_COLORS} label={statusText(row, t)} />,
    valueGetter: (row) => statusText(row, t),
  };
}

/** Who is working the item; the All tab names its field differently, so the field is the caller's. */
export function assigneeColumn<T extends { assigned_name: string | null }>(t: Translate, field: 'assigned_user_id' | 'assigned_name' = 'assigned_user_id'): DuncitColumn<T> {
  return {
    field,
    headerName: t('marketing.inbox.colAssignee'),
    type: 'text',
    minWidth: 140,
    sortable: false,
    filterable: false,
    valueGetter: (row) => row.assigned_name || t('marketing.inbox.nobody'),
  };
}
