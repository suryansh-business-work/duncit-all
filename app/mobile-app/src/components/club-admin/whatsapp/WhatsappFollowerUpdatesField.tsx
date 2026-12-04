import { Controller, useWatch, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';
import {
  CLUB_WA_FOLLOWER_MODES,
  type ClubWaSettingsFormInput,
  type ClubWaSettingsValues,
} from '@duncit/forms/schemas';

import { FormTextField } from '@/components/FormTextField';
import { ChipSelectField } from '@/components/create-pod';
import { useTranslation } from '@/hooks/useTranslation';
import { FOLLOWER_MODE_LABEL } from './clubWhatsapp.labels';
import { WhatsappSubheading } from './WhatsappSection';

interface Props {
  control: Control<ClubWaSettingsFormInput, unknown, ClubWaSettingsValues>;
}

/** When the club's followers hear that someone booked a pod: never, at every booking, or every Nth. */
export function WhatsappFollowerUpdatesField({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const mode = useWatch({ control, name: 'follower_update_mode' });
  const options = CLUB_WA_FOLLOWER_MODES.map((value) => ({
    value,
    label: t(FOLLOWER_MODE_LABEL[value]),
  }));
  return (
    <YStack gap={10}>
      <WhatsappSubheading
        title={t('directory.clubs.whatsapp.followers.title')}
        hint={t('directory.clubs.whatsapp.followers.hint')}
      />
      <Controller
        control={control}
        name="follower_update_mode"
        render={({ field }) => (
          <ChipSelectField
            label={t('directory.clubs.whatsapp.followers.mode')}
            options={options}
            value={field.value}
            onChange={field.onChange}
            testID="club-wa-follower-mode"
          />
        )}
      />
      {mode === 'EVERY_N_JOINS' ? (
        <FormTextField
          control={control}
          name="follower_update_every"
          label={t('directory.clubs.whatsapp.followers.every')}
          keyboardType="number-pad"
          digitsOnly
        />
      ) : null}
    </YStack>
  );
}
