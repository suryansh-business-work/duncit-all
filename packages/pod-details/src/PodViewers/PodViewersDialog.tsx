import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import {
  Alert,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  Pagination,
  Stack,
  Typography,
} from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import { usePodDetailsScope } from '../scope';
import PodViewerItem from './PodViewerItem';
import type { PodViewersPage } from './types';

const PAGE_SIZE = 25;

interface Props {
  podDocId: string;
  podTitle?: string | null;
  open: boolean;
  onClose: () => void;
}

/**
 * Who opened a pod — the people behind its views (hits). Each signed-in viewer
 * is one row with how often and when they last looked; every view made without
 * signing in shares one "Anonymous" row; views counted before viewers were
 * recorded are reported as a number, never as invented people.
 *
 * The operation comes from the pod-details scope (ADMIN outside one), so a club
 * admin and a regional manager read the same list through their own gated query.
 */
export default function PodViewersDialog({ podDocId, podTitle, open, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const scope = usePodDetailsScope();
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery<{ podViewers: PodViewersPage }>(scope.viewers, {
    variables: { id: podDocId, page, pageSize: PAGE_SIZE },
    skip: !open || !podDocId,
    fetchPolicy: 'cache-and-network',
  });
  const board = data?.podViewers;
  const pages = board ? Math.max(1, Math.ceil(board.total_rows / board.page_size)) : 1;
  const title = podTitle
    ? t('podDetailsPanel.podViewers.title', { vars: { title: podTitle } })
    : t('podDetailsPanel.podViewers.titleNoPod');

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="pod-viewers-title" data-testid="pod-viewers-dialog">
      <DialogTitle id="pod-viewers-title">{title}</DialogTitle>
      <DialogContent dividers>
        {loading && !board && (
          <Stack sx={{ alignItems: 'center', py: 3 }}>
            <CircularProgress size={28} aria-label={title} />
          </Stack>
        )}
        {error && !board && (
          <Alert
            severity="error"
            action={<DuncitButton size="small" onClick={() => refetch()}>{t('podDetailsPanel.podViewers.retry')}</DuncitButton>}
          >
            {t('podDetailsPanel.podViewers.loadFailed')}
          </Alert>
        )}
        {board && (
          <Stack spacing={2}>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }} data-testid="pod-viewers-summary">
              <Chip size="small" label={t('podDetailsPanel.podViewers.totalViews', { vars: { count: board.total_views } })} />
              <Chip size="small" variant="outlined" label={t('podDetailsPanel.podViewers.signedIn', { vars: { count: board.viewers } })} />
              <Chip size="small" variant="outlined" label={t('podDetailsPanel.podViewers.anonymousViews', { vars: { count: board.anonymous_views } })} />
              {board.untracked_views > 0 && (
                <Chip size="small" variant="outlined" label={t('podDetailsPanel.podViewers.untracked', { vars: { count: board.untracked_views } })} />
              )}
            </Stack>
            {board.rows.length === 0 ? (
              <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="pod-viewers-empty">
                {t('podDetailsPanel.podViewers.empty')}
              </Typography>
            ) : (
              <List dense disablePadding>
                {board.rows.map((row) => (
                  <PodViewerItem key={row.user_id ?? 'anonymous'} row={row} />
                ))}
              </List>
            )}
            {pages > 1 && (
              <Pagination count={pages} page={page} onChange={(_event, next) => setPage(next)} size="small" sx={{ alignSelf: 'center' }} />
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose}>{t('podDetailsPanel.podViewers.close')}</DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
