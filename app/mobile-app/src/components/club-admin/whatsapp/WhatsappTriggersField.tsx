import { Controller, useWatch, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';
import type { ClubWaSettingsFormInput, ClubWaSettingsValues } from '@duncit/forms/schemas';

import { ToggleRow } from '@/components/ToggleRow';
import { useTranslation } from '@/hooks/useTranslation';
import { TRIGGER_LABEL } from './clubWhatsapp.labels';
import { WhatsappSubheading } from './WhatsappSection';

interface Props {
  control: Control<ClubWaSettingsFormInput, unknown, ClubWaSettingsValues>;
}

/** Each happening the club may announce, on or off on its own. */
export function WhatsappTriggersField({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const triggers = useWatch({ control, name: 'triggers' });
  return (
    <YStack gap={4}>
      <WhatsappSubheading title={t('directory.clubs.whatsapp.triggersTitle')} />
      {triggers.map((entry, index) => (
        <Controller
          key={entry.trigger}
          control={control}
          name={`triggers.${index}.enabled`}
          render={({ field }) => (
            <ToggleRow
              label={t(TRIGGER_LABEL[entry.trigger])}
              value={field.value}
              onChange={field.onChange}
              testID={`club-wa-trigger-${entry.trigger}`}
            />
          )}
        />
      ))}
    </YStack>
  );
}
