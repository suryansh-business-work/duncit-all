import { useMemo } from 'react';
import { Controller, useForm, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { weekdayLabels } from '@duncit/slots';
import {
  makeOpeningHoursSchema,
  openingHoursValues,
  toOpeningHoursInput,
  type OpeningHoursSource,
  type OpeningHoursValues,
} from '@duncit/forms/schemas';

import { SectionHeader } from '@/components/SectionHeader';
import { SurfaceCard } from '@/components/SurfaceCard';
import { SelectChip } from '@/components/venue-availability/SelectChip';
import { TimePickerField } from '@/components/venue-availability/TimePickerField';
import { SetupSaveBar } from '@/components/venue-setup/SetupSaveBar';
import { useSetupSave } from '@/components/venue-setup/useSetupSave';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { UpdateVenueSettingsDocument } from '@/graphql/venue-availability';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';

const DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

function TimeField({
  control,
  name,
  label,
}: Readonly<{ control: Control<OpeningHoursValues>; name: 'open' | 'close'; label: string }>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <YStack flex={1} gap={4}>
          <TimePickerField
            testID={`opening-hours-${name}`}
            label={label}
            value={field.value}
            onChange={field.onChange}
          />
          <FieldError message={fieldState.error?.message} testID={`opening-hours-${name}-error`} />
        </YStack>
      )}
    />
  );
}

interface Props {
  venueId: string;
  settings: OpeningHoursSource | null | undefined;
  /** Re-reads the venues, whose settings hold the hours. */
  onSaved: () => void;
}

/** When the venue opens and closes, and the days it is closed every week — `updateVenueSettings`. */
export function OpeningHoursCard({ venueId, settings, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const days = weekdayLabels(t);
  const schema = useMemo(() => makeOpeningHoursSchema(t), [t]);
  const form = useForm<OpeningHoursValues, unknown, OpeningHoursValues>({
    resolver: formResolver<OpeningHoursValues>(schema),
    defaultValues: openingHoursValues(settings),
  });
  const status = useSetupSave();

  const submit = form.handleSubmit((values) =>
    status.run(async () => {
      await graphqlRequest(
        UpdateVenueSettingsDocument,
        { venue_doc_id: venueId, input: toOpeningHoursInput(values) },
        { auth: true },
      );
      form.reset(values);
      onSaved();
    }),
  );

  return (
    <SurfaceCard gap={16} testID="opening-hours">
      <YStack gap={4}>
        <SectionHeader title={t('partners.venueSetup.hoursTitle')} />
        <Text fontSize={13} color="$muted">
          {t('partners.venueSetup.hoursSubtitle')}
        </Text>
      </YStack>
      <XStack gap={12}>
        <TimeField control={form.control} name="open" label={t('partners.venueSetup.opensAt')} />
        <TimeField control={form.control} name="close" label={t('partners.venueSetup.closesAt')} />
      </XStack>
      <Controller
        control={form.control}
        name="weekly_off_days"
        render={({ field }) => (
          <YStack gap={6}>
            <Text fontSize={14} fontWeight="600" color="$color">
              {t('partners.venueSetup.weeklyOff')}
            </Text>
            <Text fontSize={12} color="$muted">
              {t('partners.venueSetup.weeklyOffHint')}
            </Text>
            <XStack
              gap={6}
              flexWrap="wrap"
              role="group"
              aria-label={t('partners.venueSetup.weeklyOff')}
            >
              {DAYS.map((day) => {
                const off = field.value.includes(day);
                return (
                  <SelectChip
                    key={days.full[day]}
                    testID={`opening-hours-off-${day}`}
                    role="checkbox"
                    label={days.short[day]}
                    ariaLabel={days.full[day]}
                    selected={off}
                    onPress={() =>
                      field.onChange(
                        off ? field.value.filter((d) => d !== day) : [...field.value, day],
                      )
                    }
                  />
                );
              })}
            </XStack>
          </YStack>
        )}
      />
      <SetupSaveBar
        testID="opening-hours"
        saving={status.saving}
        saved={status.saved}
        error={status.error}
        dirty={form.formState.isDirty}
        onSave={() => fireAndForget(submit())}
      />
    </SurfaceCard>
  );
}
