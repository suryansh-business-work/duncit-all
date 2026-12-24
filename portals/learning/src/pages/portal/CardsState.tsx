import type { ReactNode } from 'react';
import { Alert, Button, LinearProgress, Skeleton, Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { StaffPages } from '../../lib/useStaffPages';

export interface CardsStateProps {
  pages: Pick<StaffPages<unknown>, 'rows' | 'loading' | 'error' | 'forbidden' | 'pagesFailed' | 'loadingMore' | 'retry'>;
  /** What an empty list says. */
  empty: string;
  children: ReactNode;
}

/** The list's loading, refused, failed and empty states around what it shows. */
export default function CardsState({ pages, empty, children }: Readonly<CardsStateProps>) {
  const { t } = useTranslation();
  if (pages.loading) {
    return (
      <Stack spacing={2} role="status" aria-label={t('learning.portal.loading')}>
        <Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(30) }} />
        <Skeleton variant="rounded" sx={{ height: (theme) => theme.spacing(30) }} />
      </Stack>
    );
  }
  if (pages.forbidden) return <Alert severity="info">{t('learning.portal.noAccess')}</Alert>;
  if (pages.error) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={pages.retry}>
            {t('mweb.tutorials.retry')}
          </Button>
        }
      >
        {t('mweb.tutorials.loadFailed')}
      </Alert>
    );
  }
  if (pages.rows.length === 0) return <Alert severity="info">{empty}</Alert>;
  return (
    <Stack spacing={2}>
      {pages.pagesFailed && (
        <Alert
          severity="warning"
          action={
            <Button color="inherit" size="small" onClick={pages.retry}>
              {t('mweb.tutorials.retry')}
            </Button>
          }
        >
          {t('learning.portal.morePagesFailed')}
        </Alert>
      )}
      {children}
      {pages.loadingMore && <LinearProgress aria-label={t('learning.portal.loadingMore')} />}
    </Stack>
  );
}
