import type { ReactNode } from 'react';
import { Alert, Card, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../motion/riseChildren';

interface Props {
  loading: boolean;
  error: string | null;
  /** Rows already on screen. */
  count: number;
  hasMore: boolean;
  emptyText: string;
  onLoadMore: () => void;
  /** Each row draws its own card, instead of sharing one split by hairlines. */
  separate?: boolean;
  /** Drawn instead of the plain `emptyText` line when there is nothing to show. */
  empty?: ReactNode;
  children: ReactNode;
}

/**
 * The states around a "Load more" list, in order: a failed first page, the
 * first page still loading, nothing to show, then the rows — one card split
 * by hairlines, or a card each — with the button that fetches the next page. Every paged
 * club-admin list renders through it.
 */
export default function PagedListBody({
  loading,
  error,
  count,
  hasMore,
  emptyText,
  onLoadMore,
  separate = false,
  empty,
  children,
}: Readonly<Props>) {
  const { t } = useTranslation();
  if (error && count === 0) return <Alert data-testid="paged-list-body-error">{error}</Alert>;
  if (loading && count === 0) {
    return (
      <Stack data-testid="paged-list-body-loading" sx={{ alignItems: 'center', py: 4 }}>
        <CircularProgress aria-label={t('mweb.a11y.loading')} size={24} />
      </Stack>
    );
  }
  if (count === 0) {
    return (
      empty ?? (
        <Typography data-testid="paged-list-body-empty" variant="body2" sx={{ color: 'text.secondary', textAlign: 'center', py: 3 }}>
          {emptyText}
        </Typography>
      )
    );
  }
  return (
    <Stack data-testid="paged-list-body" spacing={1.5}>
      {error && <Alert data-testid="paged-list-body-error">{error}</Alert>}
      {separate ? (
        <Stack data-testid="paged-list-body-cards" spacing={1.5} sx={RISE_CHILDREN_SX}>{children}</Stack>
      ) : (
        <Card>
          <Stack divider={<Divider sx={{ mx: 2 }} />} sx={RISE_CHILDREN_SX}>{children}</Stack>
        </Card>
      )}
      {hasMore && (
        <DuncitButton
          data-testid="paged-list-body-load-more"
          variant="outlined"
          onClick={onLoadMore}
          disabled={loading}
          sx={{ alignSelf: 'center' }}
        >
          {t('mweb.clubStudio.loadMore')}
        </DuncitButton>
      )}
    </Stack>
  );
}
