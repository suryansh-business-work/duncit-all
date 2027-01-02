import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { format, parseISO } from 'date-fns';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { radii } from '@duncit/auth-tokens';
import {
  DELETION_MODES,
  DELETION_REASON_MAX,
  deletionDateHint,
  makeDeletionRequestSchema,
  type DeletionRequestValues,
} from '@duncit/forms/schemas';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { DateTimePickerField } from '@/components/venue-availability/DateTimePickerField';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';

/** Each choice's title and plain-language consequence. */
const MODE_COPY = {
  WAIT_FOR_ORDERS: {
    title: 'partners.deletionRequest.modeWaitTitle',
    body: 'partners.deletionRequest.modeWaitBody',
    id: 'wait',
  },
  CANCEL_AND_REFUND: {
    title: 'partners.deletionRequest.modeCancelTitle',
    body: 'partners.deletionRequest.modeCancelBody',
    id: 'cancel',
  },
} as const;

/** The server's day format for `scheduled_for`. */
const DAY = 'yyyy-MM-dd';

interface Props {
  earliest: string;
  latest: string;
  defaultValues: DeletionRequestValues;
  busy: boolean;
  apiError: string | null;
  onSubmit: (values: DeletionRequestValues) => void;
  onCancel: () => void;
}

/**
 * What happens to running orders, the deletion day and an optional reason —
 * the shared Zod rules. RN twin of the Partner app's DeletionRequestForm.
 */
export function DeletionRequestForm({
  earliest,
  latest,
  defaultValues,
  busy,
  apiError,
  onSubmit,
  onCancel,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { primary, muted } = useThemeColors();
  const schema = useMemo(
    () => makeDeletionRequestSchema(t, earliest, latest),
    [t, earliest, latest],
  );
  const { control, handleSubmit } = useForm<DeletionRequestValues, unknown, DeletionRequestValues>({
    defaultValues,
    resolver: formResolver<DeletionRequestValues>(schema),
    mode: 'onBlur',
  });

  return (
    <YStack gap={12} testID="deletion-request-form">
      {apiError ? (
        <Text role="alert" fontSize={13} color="$danger" testID="deletion-request-error">
          {apiError}
        </Text>
      ) : null}
      <Controller
        control={control}
        name="mode"
        render={({ field }) => (
          <YStack role="radiogroup" aria-label={t('partners.deletionRequest.modeLegend')} gap={8}>
            <Text fontSize={14} fontWeight="700" color="$color">
              {t('partners.deletionRequest.modeLegend')}
            </Text>
            {DELETION_MODES.map((mode) => {
              const copy = MODE_COPY[mode];
              const checked = field.value === mode;
              return (
                <XStack
                  key={mode}
                  role="radio"
                  aria-checked={checked}
                  tabIndex={0}
                  gap={8}
                  alignItems="flex-start"
                  padding={12}
                  borderRadius={radii.lg}
                  borderWidth={1}
                  borderColor={checked ? '$primary' : '$borderColor'}
                  pressStyle={PRESS_STYLE.row}
                  onPress={() => field.onChange(mode)}
                  testID={`deletion-mode-${copy.id}`}
                >
                  <MaterialIcons
                    name={checked ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={20}
                    color={checked ? primary : muted}
                  />
                  <YStack flex={1} gap={2}>
                    <Text fontSize={14} fontWeight="600" color="$color">
                      {t(copy.title)}
                    </Text>
                    <Text fontSize={13} color="$muted">
                      {t(copy.body)}
                    </Text>
                  </YStack>
                </XStack>
              );
            })}
          </YStack>
        )}
      />
      <Controller
        control={control}
        name="scheduled_for"
        render={({ field, fieldState }) => (
          <YStack gap={4}>
            <DateTimePickerField
              label={t('partners.deletionRequest.dateLabel')}
              value={field.value ? parseISO(field.value) : null}
              onChange={(day) => field.onChange(format(day, DAY))}
              minDateTime={parseISO(earliest)}
              hint={deletionDateHint(t, { earliest, latest }, formatDate)}
              testID="deletion-request-date"
            />
            {fieldState.error ? (
              <Text role="alert" fontSize={12} color="$danger" testID="deletion-request-date-error">
                {fieldState.error.message}
              </Text>
            ) : null}
          </YStack>
        )}
      />
      <FormTextField
        control={control}
        name="reason"
        label={t('partners.deletionRequest.reasonLabel')}
        hint={t('partners.deletionRequest.reasonHint')}
        multiline
        numberOfLines={2}
        maxLength={DELETION_REASON_MAX}
      />
      <XStack gap={12}>
        <YStack flex={1}>
          <DuncitButton
            label={t('shell.common.cancel')}
            variant="outline"
            fullWidth
            disabled={busy}
            testID="deletion-request-cancel"
            onPress={onCancel}
          />
        </YStack>
        <YStack flex={1}>
          <DuncitButton
            label={t('partners.deletionRequest.submit')}
            tone="danger"
            fullWidth
            loading={busy}
            testID="deletion-request-submit"
            onPress={handleSubmit(onSubmit)}
          />
        </YStack>
      </XStack>
    </YStack>
  );
}
