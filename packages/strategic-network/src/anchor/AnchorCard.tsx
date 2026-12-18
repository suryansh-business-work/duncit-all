import { Alert, Card, CardContent, Stack, Typography } from '@mui/material';
import MyLocationIcon from '@mui/icons-material/MyLocation';
import { useMutation } from '@apollo/client/react';
import { DuncitButton } from '@duncit/buttons';
import { notify, notifySuccess } from '@duncit/dialogs';
import { useDateFormat } from '@duncit/app-settings';
import { STRATEGIC_CENTRE_KEY, STRATEGIC_LOCATION_SOURCE_KEY, strategicPlaceText } from '@duncit/utils';
import { answerOf, attempt } from '../attempt';
import FactList, { type Fact } from '../FactList';
import { useTranslation } from '../i18n';
import LinkButton from '../LinkButton';
import { RESOLVE_STRATEGIC_LOCATION } from '../queries';
import { OnboardingStatusChip, ResearchStatusChip, ScoreChip, TypeChip } from '../StrategicChips';
import type { Entity } from '../types';

/** Where the centre is, how it was found and when; only what is known. */
function useCentreFacts(anchor: Entity): Fact[] {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const kind = anchor.centre_kind ? t(STRATEGIC_CENTRE_KEY[anchor.centre_kind]) : '';
  const source = anchor.location_source ? t('strategic.anchor.foundVia', { vars: { source: t(STRATEGIC_LOCATION_SOURCE_KEY[anchor.location_source]) } }) : '';
  const address = [anchor.location_label, anchor.address || strategicPlaceText(anchor)].filter(Boolean).join(', ');
  const checked = anchor.location_verified_at ? t('strategic.anchor.verifiedOn', { vars: { date: formatDate(anchor.location_verified_at) } }) : '';
  return [
    { label: t('strategic.anchor.centre'), value: kind },
    { label: t('strategic.contact.address'), value: address },
    { label: t('strategic.anchor.source'), value: [source, checked].filter(Boolean).join(', ') },
  ].filter((fact) => fact.value !== '');
}

interface Props {
  anchor: Entity;
  /** Shown only where the reader is not already in Strategic Onboarding. */
  linkHome: boolean;
  onChanged: () => void;
}

/** Who the research is around: its place and how sure that is, its standing and its records. */
export default function AnchorCard({ anchor, linkHome, onChanged }: Readonly<Props>) {
  const { t } = useTranslation();
  const facts = useCentreFacts(anchor);
  const [resolve] = useMutation<{ resolveStrategicLocation: { resolved: boolean } }>(RESOLVE_STRATEGIC_LOCATION);
  const located = typeof anchor.lat === 'number';

  const locate = () =>
    attempt(async () => {
      const { resolveStrategicLocation } = answerOf(await resolve({ variables: { id: anchor.id, refresh: true } }));
      if (resolveStrategicLocation.resolved) notifySuccess(t('strategic.anchor.placeFound'));
      else notify(t('strategic.anchor.placeNotFound'), 'warning');
      onChanged();
    });

  return (
    <Card variant="outlined" data-testid="strategic-anchor-card">
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
            <Typography variant="h6" component="h2">
              {anchor.name}
            </Typography>
            <TypeChip type={anchor.entity_type} />
            <OnboardingStatusChip status={anchor.onboarding_status} />
            <ResearchStatusChip status={anchor.research_status} />
            <ScoreChip label={t('strategic.anchor.quality')} score={anchor.quality_score} />
          </Stack>
          {located ? <FactList facts={facts} /> : <Alert severity="warning">{t('strategic.anchor.noPlace')}</Alert>}
          {anchor.identity_pending ? <Alert severity="warning">{anchor.identity_note || t('strategic.anchor.identityPending')}</Alert> : null}
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            <DuncitButton size="small" startIcon={<MyLocationIcon />} onClick={locate} data-testid="strategic-locate">
              {t('strategic.anchor.refreshPlace')}
            </DuncitButton>
            <LinkButton href={anchor.directions_url}>{t('strategic.anchor.directions')}</LinkButton>
            <LinkButton href={anchor.partner_url}>{t('strategic.anchor.openPartner')}</LinkButton>
            <LinkButton href={anchor.crm_url}>{t('strategic.anchor.openCrm')}</LinkButton>
            {linkHome ? <LinkButton href={anchor.onboarding_url}>{t('strategic.anchor.openHere')}</LinkButton> : null}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
