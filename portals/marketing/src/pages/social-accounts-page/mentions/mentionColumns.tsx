import { Link, Typography } from '@mui/material';
import type { DuncitColumn } from '@duncit/table';
import type { SocialMention, SocialMentionKind } from './mentions.queries';

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** Keys written out in full, so the translation gate sees each one. */
const KIND_LABEL: Record<SocialMentionKind, string> = {
  CAPTION: 'marketing.socialMentions.kindCaption',
  COMMENT: 'marketing.socialMentions.kindComment',
};

/** What they wrote, or why it could not be read. */
export const mentionText = (t: Translate, row: SocialMention) => row.text || (row.read_error ? t('marketing.socialMentions.unread', { vars: { reason: row.read_error } }) : '');

/** When, which account, who, where and what they wrote, with a link to it on the network. */
export function mentionColumns(t: Translate, formatDateTime: (value: string) => string): Array<DuncitColumn<SocialMention>> {
  return [
    { field: 'mentioned_at', headerName: t('marketing.socialMentions.colWhen'), type: 'date', width: 190, valueGetter: (row) => formatDateTime(row.mentioned_at) },
    { field: 'account_name', headerName: t('marketing.socialMentions.colAccount'), type: 'text', width: 180 },
    { field: 'username', headerName: t('marketing.socialMentions.colWho'), type: 'text', width: 160, valueGetter: (row) => (row.username ? `@${row.username}` : '') },
    { field: 'kind', headerName: t('marketing.socialMentions.colWhere'), type: 'text', width: 140, valueGetter: (row) => t(KIND_LABEL[row.kind]) },
    {
      field: 'text',
      headerName: t('marketing.socialMentions.colText'),
      type: 'text',
      flex: 1,
      minWidth: 280,
      valueGetter: (row) => mentionText(t, row),
      cellRenderer: (row) => (
        <Typography variant="body2" color={row.text ? 'text.primary' : 'text.secondary'}>
          {mentionText(t, row)}
        </Typography>
      ),
    },
    {
      field: 'permalink',
      headerName: t('marketing.socialMentions.colOpen'),
      type: 'text',
      width: 140,
      cellRenderer: (row) =>
        row.permalink ? (
          <Link href={row.permalink} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()}>
            {t('marketing.socialMentions.open')}
          </Link>
        ) : null,
    },
  ];
}
