import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { nearbyCentreSourceText, nearbyCentreText, nearbyCountText } from '@duncit/utils';
import type { ReactNode } from 'react';
import { useTranslation } from '../i18n';
import LinkButton from '../LinkButton';
import { OnboardingStatusChip, ScoreChip, TypeChip } from '../StrategicChips';
import type { NearbyMap } from '../types';

/** What the list is now, one short line each; empty for a list nobody has made. */
function useSummaryLines(map: NearbyMap): string[] {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  if (!map.refreshed_at) return [];
  const vars = { date: formatDateTime(map.refreshed_at), name: map.refreshed_by };
  return [
    nearbyCountText(t, map),
    map.in_progress > 0 ? t('strategic.nearby.inProgressCount', { count: map.in_progress }) : '',
    map.truncated ? t('strategic.nearby.truncated') : '',
    [t('strategic.nearby.refreshed', { vars }), map.next_refresh_at ? t('strategic.nearby.nextRefresh', { vars: { date: formatDateTime(map.next_refresh_at) } }) : ''].filter(Boolean).join('. '),
  ].filter(Boolean);
}

interface Props {
  map: NearbyMap;
  /** Shown only where the reader is not already in Strategic Onboarding. */
  linkHome: boolean;
  children: ReactNode;
}

/** Whose neighbourhood this is, the address it is measured from, and what was found. */
export default function NearbySummary({ map, linkHome, children }: Readonly<Props>) {
  const { t } = useTranslation();
  const { anchor, centre } = map;
  const lines = useSummaryLines(map);
  const address = centre ? [centre.label, nearbyCentreText(t, centre)].filter(Boolean).join(', ') : '';
  return (
    <Card variant="outlined" data-testid="nearby-summary">
      <CardContent>
        <Stack spacing={1.25}>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
            <Typography variant="h6" component="h2">
              {anchor.name}
            </Typography>
            <TypeChip type={anchor.entity_type} />
            <OnboardingStatusChip status={anchor.onboarding_status} />
            <ScoreChip label={t('strategic.anchor.quality')} score={anchor.quality_score} />
          </Stack>
          {centre ? (
            <Typography variant="body2" data-testid="nearby-centre">
              {`${t('strategic.nearby.centre.label')}: ${address} (${nearbyCentreSourceText(t, centre)})`}
            </Typography>
          ) : null}
          {map.status === 'UNRESOLVED' ? (
            <Alert severity="warning" data-testid="nearby-unverified">
              <strong>{t('strategic.nearby.verify.title')}</strong> {t('strategic.nearby.verify.body')}
            </Alert>
          ) : null}
          {map.status === 'NEVER' && !map.can_manage ? <Typography variant="body2">{t('strategic.nearby.readOnlyNever')}</Typography> : null}
          {lines.map((line) => (
            <Typography key={line} variant="body2" sx={{ color: 'text.secondary' }}>
              {line}
            </Typography>
          ))}
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
            {children}
            <LinkButton href={anchor.crm_url}>{t('strategic.anchor.openCrm')}</LinkButton>
            {linkHome ? <LinkButton href={anchor.onboarding_url}>{t('strategic.anchor.openHere')}</LinkButton> : <LinkButton href={anchor.partner_url}>{t('strategic.anchor.openPartner')}</LinkButton>}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
