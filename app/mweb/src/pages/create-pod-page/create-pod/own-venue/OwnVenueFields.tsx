import { useState } from 'react';
import { Stack } from '@mui/material';
import { newPlaceSessionToken, savedHostVenueValues, type SavedHostVenue } from '@duncit/utils';
import { useTranslation } from '../../../../i18n/useTranslation';
import MoreOptionsSection from '../MoreOptionsSection';
import type { CreatePodForm } from '../create-pod.types';
import OwnVenueDetails from './OwnVenueDetails';
import OwnVenueRules from './OwnVenueRules';
import SavedVenuePicker from './SavedVenuePicker';
import { useHostVenueOptions } from './useHostVenueOptions';

/** The host's own venue: what it means, their past venues to fill it in one tap,
 * and the venue's details — folded once a past one has filled them. */
export default function OwnVenueFields({ form }: Readonly<{ form: CreatePodForm }>) {
  const { t } = useTranslation();
  const options = useHostVenueOptions();
  const [session, setSession] = useState(newPlaceSessionToken);
  const [picked, setPicked] = useState('');
  const newSession = () => setSession(newPlaceSessionToken());
  const { errors } = form.formState;

  const fill = (venue: SavedHostVenue) => {
    const values = savedHostVenueValues(venue);
    (Object.keys(values) as (keyof typeof values)[]).forEach((name) =>
      form.setValue(name, values[name], { shouldDirty: true, shouldValidate: true }),
    );
    setPicked(venue.id);
    newSession();
  };
  const details = <OwnVenueDetails form={form} options={options} session={session} onNewSession={newSession} />;

  return (
    <Stack spacing={2}>
      <OwnVenueRules pct={options?.own_venue_commission_pct} />
      <SavedVenuePicker picked={picked} onPick={fill} />
      {picked ? (
        <MoreOptionsSection
          testId="own-venue-details-fold"
          title={t('mweb.createPod.ownVenue.saved.details')}
          hint={t('mweb.createPod.ownVenue.saved.detailsHint')}
          forceOpen={Boolean(errors.own_venue_name || errors.own_venue_address || errors.own_venue_landmark)}
        >
          {details}
        </MoreOptionsSection>
      ) : (
        details
      )}
    </Stack>
  );
}
