import { Typography } from '@mui/material';
import { useTranslation } from '../i18n/useTranslation';

/** Read by a screen reader, drawn by nobody: a dashboard opens on its own panels. */
const HIDDEN = { position: 'absolute', width: '1px', height: '1px', m: '-1px', p: 0, border: 0, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' } as const;

/** A dashboard's one h1 (WCAG 1.3.1), without a greeting above the panels. */
export function DashboardHeading({ name }: Readonly<{ name: string }>) {
  const { t } = useTranslation();
  return (
    <Typography component="h1" data-testid="dashboard-heading" sx={HIDDEN}>
      {t('shell.welcome.heading', { vars: { name } })}
    </Typography>
  );
}
