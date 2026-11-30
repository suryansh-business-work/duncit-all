import { useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Chip, Divider, Skeleton, Stack, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { InfoRow } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import type { AppBuildPlatform } from '../../../app-builds/queries';
import { DISTRIBUTION_STATE_COLOR, DISTRIBUTION_STATE_KEY } from '../../labels';
import { MOBILE_DISTRIBUTION, type MobileApp, type MobileDistribution } from '../../queries';
import DistributionForm from './distribution.form';
import DistributionGuide from './DistributionGuide';
import { useDistributionActions } from './useDistributionActions';

const VISIBILITY_KEY: Record<string, string> = {
  YES: 'techMobile.visibilityYes',
  NO: 'techMobile.visibilityNo',
  UNKNOWN: 'techMobile.visibilityUnknown',
};

/** What is known and how: the person's confirmation, and the store's public page — never one dressed as the other. */
function VerificationFacts({ stored }: Readonly<{ stored: MobileDistribution }>) {
  const { t } = useTranslation();
  const never = t('techMobile.never');
  return (
    <Stack spacing={0.5} data-testid="verification-facts">
      <InfoRow variant="split" label={t('techMobile.verificationSource')} value={t(stored.confirmed_at ? 'techMobile.sourceOperator' : 'techMobile.sourceNone')} />
      <InfoRow
        variant="split"
        label={t('techMobile.lastVerified')}
        value={stored.confirmed_at ? `${formatDateTime(stored.confirmed_at)} · ${stored.confirmed_by}` : never}
      />
      <InfoRow variant="split" label={t('techMobile.publicPage')} value={t(VISIBILITY_KEY[stored.public_visibility])} />
      <InfoRow
        variant="split"
        label={t('techMobile.publicCheckedAt')}
        value={stored.public_checked_at ? `${formatDateTime(stored.public_checked_at)} · ${stored.public_detail}` : never}
      />
    </Stack>
  );
}

interface Props {
  app: MobileApp;
  platform: AppBuildPlatform;
}

/** One store's private distribution: the guide, the organizations, and what has been verified. */
export default function PlatformDistribution({ app, platform }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, error, refetch } = useQuery(MOBILE_DISTRIBUTION, {
    variables: { app: app.app, platform },
    fetchPolicy: 'network-only',
  });
  const actions = useDistributionActions(app, platform, refetch);
  const stored = data?.mobileDistribution;
  const { saving, confirming, checking } = actions.busy;

  return (
    <Card data-testid={`distribution-${platform.toLowerCase()}`}>
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" useFlexGap sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="subtitle1" component="h2" sx={{ mr: 'auto' }}>
              {t(platform === 'ANDROID' ? 'techMobile.distributionGoogleTitle' : 'techMobile.distributionAppleTitle')}
            </Typography>
            {stored && <Chip size="small" color={DISTRIBUTION_STATE_COLOR[stored.state]} label={t(DISTRIBUTION_STATE_KEY[stored.state])} />}
          </Stack>
          {error && <Alert severity="error">{parseApiError(error)}</Alert>}
          {!stored && !error && <Skeleton height={240} data-testid="distribution-loading" />}
          {stored?.state === 'PUBLICLY_VISIBLE' && (
            <Alert severity="error">{t('techMobile.publiclyVisible', { vars: { detail: stored.public_detail } })}</Alert>
          )}
          <DistributionGuide platform={platform} />
          <Divider />
          {stored && (
            <>
              <DistributionForm platform={platform} stored={stored} busy={saving} onSubmit={actions.onSave} />
              <Divider />
              <VerificationFacts stored={stored} />
              <Alert severity="info">{t('techMobile.verificationHonest')}</Alert>
              <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
                <DuncitButton variant="outlined" loading={checking} onClick={actions.onCheck}>
                  {t('techMobile.checkVisibility')}
                </DuncitButton>
                <DuncitButton variant="contained" loading={confirming} onClick={actions.onConfirm}>
                  {t('techMobile.confirmAction')}
                </DuncitButton>
              </Stack>
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
