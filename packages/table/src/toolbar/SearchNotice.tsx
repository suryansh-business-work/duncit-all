import Typography from '@mui/material/Typography';
import { useTranslation } from '../i18n';
import type { TableSearchControl } from '../search/useTableSearch';

/** Under the toolbar: what an AI search understood, or why it fell back to plain text. */
export function SearchNotice({ search }: Readonly<{ search: TableSearchControl }>) {
  const { t } = useTranslation();
  if (search.busy) {
    return (
      <Typography role="status" variant="body2" sx={{ mt: 1, color: 'text.secondary' }} data-testid="table-search-notice">
        {t('shell.table.searchAiBusy')}
      </Typography>
    );
  }
  if (!search.notice) return null;
  return (
    <Typography
      role="status"
      variant="body2"
      sx={{ mt: 1, color: search.notice.tone === 'warning' ? 'warning.main' : 'text.secondary' }}
      data-testid="table-search-notice"
    >
      {search.notice.text}
    </Typography>
  );
}
