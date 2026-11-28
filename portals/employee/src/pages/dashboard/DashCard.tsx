import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import { Box, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { QueryGuard, SectionCard } from '@duncit/ui';

interface Props {
  title: string;
  icon: ReactNode;
  /** The page the card summarises. */
  to: string;
  linkLabel: string;
  testId: string;
  loading: boolean;
  error: unknown;
  /** True once loaded with nothing to show — including before HR has added the employee. */
  empty: boolean;
  emptyText: string;
  children: ReactNode;
}

/**
 * One compact dashboard card: a small spinner while it loads, an error line
 * if its query fails, a friendly line when there is nothing yet, and a link to
 * the page it summarises. One card failing never takes the others down.
 */
export default function DashCard({ title, icon, to, linkLabel, testId, loading, error, empty, emptyText, children }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard
      title={title}
      icon={icon}
      action={
        <DuncitButton component={RouterLink} to={to} size="small" data-testid={`${testId}-open`}>
          {linkLabel}
        </DuncitButton>
      }
    >
      <QueryGuard loading={loading} error={error} errorText={t('employeeSelf.dashboard.loadFailed')} spinnerSize={24} spinnerSx={{ py: 2 }} loadingLabel={title}>
        <Box data-testid={testId}>
          {empty ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid={`${testId}-empty`}>
              {emptyText}
            </Typography>
          ) : (
            children
          )}
        </Box>
      </QueryGuard>
    </SectionCard>
  );
}
