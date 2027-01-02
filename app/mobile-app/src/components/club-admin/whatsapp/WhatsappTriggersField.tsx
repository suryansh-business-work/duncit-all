import { Fragment } from 'react';
import { Controller, useWatch, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';
import type { ClubWaSettingsFormInput, ClubWaSettingsValues } from '@duncit/forms/schemas';

import { SurfaceCard } from '@/components/SurfaceCard';
import { ToggleRow } from '@/components/ToggleRow';
import { RowDivider } from '@/components/club-admin/NavRow';
import { useTranslation } from '@/hooks/useTranslation';
import { TRIGGER_LABEL } from './clubWhatsapp.labels';

interface Props {
  control: Control<ClubWaSettingsFormInput, unknown, ClubWaSettingsValues>;
}

/** Each happening the club may announce, on or off on its own. */
export function WhatsappTriggersField({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const triggers = useWatch({ control, name: 'triggers' });
  return (
    <SurfaceCard paddingVertical={4} paddingHorizontal={0}>
      {triggers.map((entry, index) => (
        <Fragment key={entry.trigger}>
          {index > 0 ? <RowDivider /> : null}
          <Controller
            control={control}
            name={`triggers.${index}.enabled`}
            render={({ field }) => (
              <YStack paddingHorizontal={16} paddingVertical={4}>
                <ToggleRow
                  label={t(TRIGGER_LABEL[entry.trigger])}
                  value={field.value}
                  onChange={field.onChange}
                  testID={`club-wa-trigger-${entry.trigger}`}
                />
              </YStack>
            )}
          />
        </Fragment>
      ))}
    </SurfaceCard>
  );
}
