import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import {
  engagementOptions,
  makeHostEngagementSchema,
  type HostEngagementStatusOption,
  type HostEngagementValues,
} from '@duncit/forms/schemas';
import { parseApiError } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { GroupLabel } from '@/components/GroupLabel';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ChipSelectField } from '@/components/create-pod/ChipSelectField';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  /** Every configured status, in order; only active ones are offered. */
  statuses: readonly HostEngagementStatusOption[];
  /** What the host is filed under now. */
  value: HostEngagementValues;
  updatedAt?: string | null;
  /** Rejects with the server's refusal, which is shown on the form. */
  onSubmit: (values: HostEngagementValues) => Promise<void>;
  /** After a save went through. */
  onSaved: () => void;
}

/**
 * Where the club admin records how reaching out went: the host's engagement
 * status (configured in Pod Settings) and a note — validated by the same shared
 * schema the Partners console's form uses (rule 27). The server only accepts an
 * active status for a real host of this club; its refusal shows here.
 */
export function HostEngagementForm({
  statuses,
  value,
  updatedAt,
  onSubmit,
  onSaved,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { onPrimary } = useThemeColors();
  const [err, setErr] = useState<string | null>(null);
  const schema = useMemo(() => makeHostEngagementSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<HostEngagementValues>({
    resolver: zodResolver(schema),
    defaultValues: value,
  });

  useEffect(() => {
    reset(value);
  }, [value, reset]);

  const options = engagementOptions(statuses, value.status_key).map((status) => ({
    value: status.key,
    label: status.is_active
      ? status.label
      : t('clubAdmin.hosts.retiredStatus', { vars: { label: status.label } }),
  }));

  const submit = handleSubmit(async (values) => {
    setErr(null);
    try {
      await onSubmit(values);
      onSaved();
    } catch (error) {
      setErr(parseApiError(error, t('mweb.studioPods.error')));
    }
  });

  return (
    <YStack gap={8}>
      <GroupLabel title={t('clubAdmin.hosts.engagementTitle')} />
      <SurfaceCard testID="club-host-engagement" gap={14}>
        {updatedAt ? (
          <Text testID="club-host-engagement-updated" fontSize={12} color="$muted">
            {t('clubAdmin.hosts.lastUpdated', { vars: { date: formatDateTime(updatedAt) } })}
          </Text>
        ) : null}
        <Controller
          control={control}
          name="status_key"
          render={({ field, fieldState }) => (
            <ChipSelectField
              label={t('clubAdmin.hosts.statusLabel')}
              options={options}
              value={field.value}
              onChange={field.onChange}
              error={fieldState.error?.message}
              required
              testID="club-host-engagement-status"
            />
          )}
        />
        <FormTextField
          control={control}
          name="note"
          label={t('clubAdmin.hosts.noteLabel')}
          hint={t('clubAdmin.hosts.noteHelper')}
          multiline
        />
        {err ? (
          <Text role="alert" testID="club-host-engagement-error" fontSize={13} color="$danger">
            {err}
          </Text>
        ) : null}
        <XStack>
          <DuncitButton
            testID="club-host-engagement-save"
            label={formState.isSubmitting ? t('clubAdmin.hosts.saving') : t('clubAdmin.hosts.save')}
            onPress={() => fireAndForget(submit())}
            disabled={formState.isSubmitting || !formState.isDirty}
            icon={<MaterialIcons name="save" size={16} color={onPrimary} />}
          />
        </XStack>
      </SurfaceCard>
    </YStack>
  );
}
