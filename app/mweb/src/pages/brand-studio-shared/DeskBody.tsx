import type { ReactNode } from 'react';
import { Alert, Skeleton } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import EmptyState from '../../components/EmptyState';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  loading: boolean;
  error: string | null;
  empty: boolean;
  emptyTitle: string;
  emptyIcon: ReactNode;
  onRetry: () => void;
  testId: string;
  children: ReactNode;
}

/**
 * A desk's list area: waiting, a failure with Retry, the empty state, or the
 * rows. A failure with rows on screen keeps the rows. Native twin: brand-studio/DeskBody.
 */
export default function DeskBody({ loading, error, empty, emptyTitle, emptyIcon, onRetry, testId, children }: Readonly<Props>) {
  const { t } = useTranslation();
  if (loading && empty) {
    return <Skeleton variant="rounded" height={160} aria-label={t('mweb.a11y.loading')} data-testid={`${testId}-loading`} />;
  }
  if (error && empty) {
    return (
      <Alert
        severity="error"
        data-testid={`${testId}-error`}
        action={
          <DuncitButton color="inherit" size="small" onClick={onRetry} data-testid={`${testId}-retry`}>
            {t('shell.common.retry')}
          </DuncitButton>
        }
      >
        {error}
      </Alert>
    );
  }
  if (empty) return <EmptyState testId={`${testId}-empty`} icon={emptyIcon} title={emptyTitle} />;
  return <>{children}</>;
}
