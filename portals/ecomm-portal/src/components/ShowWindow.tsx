import { Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';

/** "Shows from … until …" for something with a schedule; nothing when it has none. */
export default function ShowWindow({ from, to }: Readonly<{ from?: string | null; to?: string | null }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  if (!from && !to) return null;
  const vars = {
    from: from ? formatDateTime(from) : t('ecommPortal.homePage.now'),
    to: to ? formatDateTime(to) : t('ecommPortal.homePage.forever'),
  };
  return (
    <Typography variant="caption" component="span" sx={{ color: 'text.secondary' }}>
      {t('ecommPortal.homePage.schedule', { vars })}
    </Typography>
  );
}
