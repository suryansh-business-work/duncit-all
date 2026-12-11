import { Link } from '@mui/material';
import type { DuncitColumn } from '@duncit/table';
import type { SocialHashtagPost } from './hashtags.queries';

type Translate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/** A count Instagram did not give shows as "hidden", never as 0. */
const countText = (t: Translate, value: number | null) => (value === null ? t('marketing.socialHashtags.hidden') : String(value));

/** When, what kind, the caption, likes and comments, with a link to the post on Instagram. */
export function hashtagColumns(t: Translate, formatDateTime: (value: string) => string): Array<DuncitColumn<SocialHashtagPost>> {
  return [
    { field: 'posted_at', headerName: t('marketing.socialHashtags.colWhen'), type: 'date', width: 190, valueGetter: (row) => (row.posted_at ? formatDateTime(row.posted_at) : '') },
    { field: 'media_type', headerName: t('marketing.socialHashtags.colType'), type: 'text', width: 150 },
    { field: 'caption', headerName: t('marketing.socialHashtags.colCaption'), type: 'text', flex: 1, minWidth: 280 },
    { field: 'likes', headerName: t('marketing.socialHashtags.colLikes'), type: 'text', width: 110, valueGetter: (row) => countText(t, row.likes) },
    { field: 'comments', headerName: t('marketing.socialHashtags.colComments'), type: 'text', width: 120, valueGetter: (row) => countText(t, row.comments) },
    {
      field: 'permalink',
      headerName: t('marketing.socialHashtags.colOpen'),
      type: 'text',
      width: 140,
      cellRenderer: (row) =>
        row.permalink ? (
          <Link href={row.permalink} target="_blank" rel="noopener noreferrer" onClick={(event) => event.stopPropagation()}>
            {t('marketing.socialHashtags.open')}
          </Link>
        ) : null,
    },
  ];
}
