import { useEffect, useMemo } from 'react';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { weekdayLabels } from '@duncit/slots';
import {
  makeOpeningHoursSchema,
  openingHoursSummary,
  openingHoursValues,
  toOpeningHoursInput,
  type OpeningHoursSource,
  type OpeningHoursValues,
} from '@duncit/forms/schemas';

import { SurfaceCard } from '@/components/SurfaceCard';
import { SelectChip } from '@/components/venue-availability/SelectChip';
import { TimePickerField } from '@/components/venue-availability/TimePickerField';
import { PinnedActions } from '@/components/PinnedActions';
import { SetupSaveBar } from '@/components/venue-setup/SetupSaveBar';
import { useSetupSave } from '@/components/venue-setup/useSetupSave';
import { FieldError } from '@/forms/venue-pricing/ControlledTimeField';
import { UpdateVenueSettingsDocument } from '@/graphql/venue-availability';
import { useDateFormat } from '@/hooks/useDateFormat';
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
        <YStack gap={4}>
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

/**
 * When the venue opens and closes, the days it is closed every week, and both
 * said back in one plain sentence. Web twin: OpeningHoursCard in
 * `@duncit/availability-calendar`.
 */
export function OpeningHoursCard({ venueId, settings, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatClock } = useDateFormat();
  const days = weekdayLabels(t);
  const schema = useMemo(() => makeOpeningHoursSchema(t), [t]);
  // Compared as text: a background refresh hands back a fresh object, and
  // resetting on that would wipe what the owner is changing.
  const stored = JSON.stringify(openingHoursValues(settings));
  const { control, handleSubmit, reset, formState } = useForm<
    OpeningHoursValues,
    unknown,
    OpeningHoursValues
  >({
    resolver: formResolver<OpeningHoursValues>(schema),
    defaultValues: openingHoursValues(settings),
  });
  const [open, close, weekly_off_days] = useWatch({
    control,
    name: ['open', 'close', 'weekly_off_days'],
  });
  const status = useSetupSave();
  useEffect(() => reset(JSON.parse(stored) as OpeningHoursValues), [stored, reset]);
  const summary = openingHoursSummary(t, { open, close, weekly_off_days }, formatClock, days.full);

  const submit = handleSubmit((values) =>
    status.run(async () => {
      await graphqlRequest(
        UpdateVenueSettingsDocument,
        { venue_doc_id: venueId, input: toOpeningHoursInput(values) },
        { auth: true },
      );
      reset(values);
      onSaved();
    }),
  );

  return (
    <SurfaceCard gap={16} testID="opening-hours">
      <YStack gap={spacing.fieldField} testID="opening-hours-times">
        <TimeField control={control} name="open" label={t('partners.venueSetup.opensAt')} />
        <TimeField control={control} name="close" label={t('partners.venueSetup.closesAt')} />
      </YStack>
      <Controller
        control={control}
        name="weekly_off_days"
        render={({ field }) => (
          <YStack gap={8}>
            <Text fontSize={14} fontWeight="600" color="$color">
              {t('partners.venueSetup.weeklyOff')}
            </Text>
            <Text fontSize={12} color="$muted">
              {t('partners.venueSetup.weeklyOffHint')}
            </Text>
            <XStack
              gap={8}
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
      {summary ? (
        <Text
          role="status"
          testID="opening-hours-summary"
          fontSize={14}
          fontWeight="600"
          color="$color"
        >
          {summary}
        </Text>
      ) : null}
      <PinnedActions>
        <SetupSaveBar
          testID="opening-hours"
          saving={status.saving}
          saved={status.saved && !formState.isDirty}
          error={status.error}
          dirty={formState.isDirty}
          onSave={() => fireAndForget(submit())}
        />
      </PinnedActions>
    </SurfaceCard>
  );
}
