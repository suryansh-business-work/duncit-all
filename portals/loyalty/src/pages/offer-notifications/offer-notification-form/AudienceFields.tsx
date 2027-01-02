import { useQuery } from '@apollo/client/react';
import { Controller, useWatch, type Control } from 'react-hook-form';
import { Alert } from '@mui/material';
import { RhfSelect } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import MemberMultiPicker from '../../../components/members/MemberMultiPicker';
import { audienceOptions } from '../labels';
import { OFFER_CITIES, type OfferCity } from '../queries';
import type { OfferNotificationValues } from './offer-notification.types';

interface Props {
  control: Control<OfferNotificationValues>;
}

/** Who gets the offer: everyone, one city's members, or members picked by name. */
export default function AudienceFields({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const audience = useWatch({ control, name: 'audience' });
  const cities = useQuery<{ locations: OfferCity[] }>(OFFER_CITIES, { skip: audience !== 'CITY' });
  return (
    <>
      <RhfSelect control={control} name="audience" label={t('loyalty.offerNotifications.audienceLabel')} options={audienceOptions(t)} />
      {audience === 'CITY' && (
        <>
          {cities.error && <Alert severity="error">{parseApiError(cities.error)}</Alert>}
          <RhfSelect
            control={control}
            name="location_id"
            label={t('loyalty.offerNotifications.cityLabel')}
            hint={t('loyalty.offerNotifications.cityHint')}
            options={(cities.data?.locations ?? []).map((city) => ({ value: city.id, label: city.location_name }))}
            disabled={cities.loading}
          />
        </>
      )}
      {audience === 'MEMBERS' && (
        <Controller
          control={control}
          name="members"
          render={({ field, fieldState }) => (
            <MemberMultiPicker
              value={field.value}
              onChange={field.onChange}
              label={t('loyalty.offerNotifications.membersLabel')}
              helperText={fieldState.error?.message ?? t('loyalty.offerNotifications.membersHint')}
              error={!!fieldState.error}
            />
          )}
        />
      )}
    </>
  );
}
