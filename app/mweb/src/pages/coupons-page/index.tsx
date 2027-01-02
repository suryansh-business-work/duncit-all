import { useSearchParams } from 'react-router';
import { Alert, CircularProgress, Stack, Typography } from '@mui/material';
import { spacing } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { copyToClipboard } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';
import PageHeader from '../../components/PageHeader';
import { notifyError, notifySuccess } from '../../components/notify';
import { useTranslation } from '../../i18n/useTranslation';
import CouponSection from './CouponSection';
import { useMyCoupons } from './useMyCoupons';

/** Coupons: the running offers on top, then every other code the member can use. Native twin: screens/CouponsScreen. */
export default function CouponsPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  // A tapped offer notification names its code: /coupons?code=…
  const { running, others, loading, error, refetch } = useMyCoupons(params.get('code'));
  const empty = !loading && !error && running.length + others.length === 0;

  const copy = async (code: string) => {
    if (await copyToClipboard(code)) notifySuccess(t('mweb.coupons.copied', { vars: { code } }));
    else notifyError(t('mweb.coupons.copyFailed'));
  };
  const onCopy = (code: string) => fireAndForget(copy(code), logs.mWeb, 'coupons', 'copy');
  const retry = () => fireAndForget(refetch(), logs.mWeb, 'coupons', 'retry');

  return (
    <Stack data-testid="coupons-page" sx={{ gap: `${spacing.sectionGap}px`, maxWidth: 640, mx: 'auto', width: '100%' }}>
      <PageHeader testId="coupons-header" title={t('mweb.coupons.title')} />
      {loading ? (
        <Stack data-testid="coupons-loading" sx={{ alignItems: 'center', py: 3 }}>
          <CircularProgress size={24} aria-label={t('mweb.a11y.loading')} />
        </Stack>
      ) : null}
      {error ? (
        <Alert severity="error" data-testid="coupons-error" action={<DuncitButton onClick={retry}>{t('mweb.coupons.retry')}</DuncitButton>}>
          {t('mweb.coupons.loadError')}
        </Alert>
      ) : null}
      {empty ? (
        <Typography data-testid="coupons-empty" variant="body2" sx={{ color: 'text.secondary', textAlign: 'center', py: 3 }}>
          {t('mweb.coupons.empty')}
        </Typography>
      ) : null}
      <CouponSection testId="coupons-running" title={t('mweb.coupons.running')} coupons={running} onCopy={onCopy} />
      <CouponSection testId="coupons-yours" title={t('mweb.coupons.yours')} coupons={others} onCopy={onCopy} />
      {running.length + others.length > 0 ? (
        <Typography variant="caption" sx={{ color: 'text.secondary', textAlign: 'center' }}>
          {t('mweb.coupons.howToUse')}
        </Typography>
      ) : null}
    </Stack>
  );
}
