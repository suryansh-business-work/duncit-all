import { Link, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';

const EMPTY = '—';

/** A stored document: its label, and a link that opens it in a new tab. */
export default function DocLink({ label, url }: Readonly<{ label: string; url: string }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={0.25}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      {url ? (
        <Link href={url} target="_blank" rel="noreferrer" variant="body2">
          {t('directory.hostEditor.openDocument')}
        </Link>
      ) : (
        <Typography variant="body2">{EMPTY}</Typography>
      )}
    </Stack>
  );
}
