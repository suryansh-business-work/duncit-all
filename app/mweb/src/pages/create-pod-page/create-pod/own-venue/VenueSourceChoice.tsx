import AddLocationAltOutlinedIcon from '@mui/icons-material/AddLocationAltOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { Box } from '@mui/material';
import { NO_DUNCIT_VENUE, type PodVenueSource } from '@duncit/utils';
import { useTranslation } from '../../../../i18n/useTranslation';
import { TypeCard } from '../PodTypeCards';
import type { CreatePodForm, CreatePodFormValues } from '../create-pod.types';
import { useHostVenueOptions } from './useHostVenueOptions';

/**
 * A Duncit approved venue or the host's own, each with what Duncit takes from
 * the host there. Nothing is drawn while Finance offers no own-venue rate, so
 * no one is charged a guessed one. Native twin: VenueSourceChoice.
 */
export default function VenueSourceChoice({ form }: Readonly<{ form: CreatePodForm }>) {
  const { t } = useTranslation();
  const options = useHostVenueOptions();
  const source = form.watch('venue_source');
  if (!options?.own_venue_enabled && source !== 'OWN') return null;

  const clear = <K extends keyof typeof NO_DUNCIT_VENUE>(name: K) =>
    form.setValue(name, NO_DUNCIT_VENUE[name] as CreatePodFormValues[K], { shouldDirty: true });
  const choose = (next: PodVenueSource) => {
    if (next === source) return;
    form.setValue('venue_source', next, { shouldDirty: true });
    form.clearErrors();
    // A Duncit booking and the host's own venue cannot both be on one pod.
    if (next === 'OWN') (Object.keys(NO_DUNCIT_VENUE) as (keyof typeof NO_DUNCIT_VENUE)[]).forEach(clear);
  };
  const cut = (pct: number | null | undefined) =>
    pct === null || pct === undefined ? '' : t('mweb.createPod.ownVenue.commission', { vars: { pct } });

  return (
    <Box data-testid="create-pod-venue-source" sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
      <TypeCard
        testId="create-pod-venue-source-duncit"
        label={t('mweb.createPod.ownVenue.duncit')}
        caption={cut(options?.duncit_venue_commission_pct)}
        icon={<StorefrontOutlinedIcon />}
        selected={source !== 'OWN'}
        onClick={() => choose('DUNCIT')}
      />
      <TypeCard
        testId="create-pod-venue-source-own"
        label={t('mweb.createPod.ownVenue.own')}
        caption={cut(options?.own_venue_commission_pct)}
        icon={<AddLocationAltOutlinedIcon />}
        selected={source === 'OWN'}
        onClick={() => choose('OWN')}
      />
    </Box>
  );
}
