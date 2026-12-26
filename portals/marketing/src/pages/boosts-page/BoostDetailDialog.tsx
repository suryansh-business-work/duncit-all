import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Link, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { ConfirmDialog, notifySuccess } from '@duncit/dialogs';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialBoost } from '@duncit/gql-types';
import { formatCurrency, parseApiError } from '@duncit/utils';
import BoostResult from './BoostResult';
import { PAUSE_SOCIAL_BOOST, SOCIAL_BOOST, START_SOCIAL_BOOST } from './queries';

interface Props {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}

/** One boost: what it is, how it is doing, and the two switches. Starting asks first, with the money named. */
export default function BoostDetailDialog({ id, onClose, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { data, loading, error: loadError, refetch } = useQuery<{ socialBoost: SocialBoost }>(SOCIAL_BOOST, {
    variables: { id, refresh: false },
    fetchPolicy: 'network-only',
  });
  const [start, { loading: starting }] = useMutation(START_SOCIAL_BOOST);
  const [pause, { loading: pausing }] = useMutation(PAUSE_SOCIAL_BOOST);
  const boost = data?.socialBoost;
  const busy = starting || pausing;

  const act = async (run: () => Promise<unknown>, done: string) => {
    setError(null);
    try {
      await run();
      notifySuccess(done);
    } catch (failure) {
      setError(parseApiError(failure));
    }
    setAsking(false);
    await refetch({ id, refresh: false });
    onChanged();
  };

  const total = boost ? formatCurrency(boost.total_budget, boost.currency) : '';
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>{t('marketing.boosts.details')}</DialogTitle>
      <DialogContent dividers>
        {loading && !boost && <CircularProgress aria-label={t('marketing.boosts.details')} />}
        {(error || loadError) && <Alert severity="error">{error ?? parseApiError(loadError)}</Alert>}
        {boost && (
          <Stack spacing={2}>
            <Typography>{boost.caption || boost.account_name}</Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {`${boost.city_names} · ${boost.age_min}–${boost.age_max} · ${total}`}
            </Typography>
            {boost.permalink && (
              <Link href={boost.permalink} target="_blank" rel="noopener noreferrer">
                {t('marketing.boosts.openPost')}
              </Link>
            )}
            {boost.error && <Alert severity="error">{boost.error}</Alert>}
            {boost.read_error && <Alert severity="warning">{t('marketing.boosts.readError', { vars: { reason: boost.read_error } })}</Alert>}
            {boost.read_at && (
              <Typography variant="caption">{t('marketing.boosts.readAt', { vars: { time: formatDateTime(boost.read_at) } })}</Typography>
            )}
            <BoostResult boost={boost} />
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={busy}>
          {t('shell.common.close')}
        </DuncitButton>
        <DuncitButton onClick={() => refetch({ id, refresh: true })} disabled={busy || loading}>
          {t('marketing.boosts.refresh')}
        </DuncitButton>
        {(boost?.status === 'ACTIVE' || boost?.status === 'STARTING') && (
          <DuncitButton color="warning" variant="contained" loading={pausing} onClick={() => act(() => pause({ variables: { id } }), t('marketing.boosts.paused'))}>
            {t('marketing.boosts.pause')}
          </DuncitButton>
        )}
        {boost?.status === 'PAUSED' && (
          <DuncitButton variant="contained" disabled={busy} onClick={() => setAsking(true)}>
            {t('marketing.boosts.start')}
          </DuncitButton>
        )}
      </DialogActions>
      {asking && boost && (
        <ConfirmDialog
          open
          title={t('marketing.boosts.startTitle')}
          message={t('marketing.boosts.startBody', { vars: { total, days: boost.days } })}
          confirmLabel={t('marketing.boosts.start')}
          loading={starting}
          onClose={() => setAsking(false)}
          onConfirm={() => act(() => start({ variables: { id } }), t('marketing.boosts.started'))}
        />
      )}
    </Dialog>
  );
}
