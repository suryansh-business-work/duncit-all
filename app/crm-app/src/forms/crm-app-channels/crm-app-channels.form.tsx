import { useEffect, useMemo } from 'react';
import { useController, useForm, type Control } from 'react-hook-form';
import { YStack } from 'tamagui';

import { DuncitButton } from '@/components/DuncitButton';
import { OptionPicker } from '@/components/OptionPicker';
import { StatusBox } from '@/components/settings-editors/StatusBox';
import { useTranslation } from '@/hooks/useTranslation';
import { formResolver } from '@/utils/form-resolver';
import {
  makeCrmAppChannelsSchema,
  type CrmAppChannelsValues,
  type SlackChannel,
} from './crm-app-channels.types';

interface FieldProps {
  control: Control<CrmAppChannelsValues>;
  name: keyof CrmAppChannelsValues;
  label: string;
  hint: string;
  channels: readonly SlackChannel[];
}

/** One channel picker, warning when the bot is not in the picked channel (it could not post). */
function ChannelField({ control, name, label, hint, channels }: Readonly<FieldProps>) {
  const { t } = useTranslation();
  const { field, fieldState } = useController({ control, name });
  const picked = channels.find((channel) => channel.id === field.value);
  const options = channels.map((channel) => ({
    value: channel.id,
    label: channel.is_private
      ? t('crm.downloadApp.settings.privateChannel', { vars: { name: channel.name } })
      : `#${channel.name}`,
  }));
  return (
    <YStack gap="$2">
      <OptionPicker
        label={label}
        value={field.value}
        options={options}
        onChange={field.onChange}
        placeholder={t('crm.downloadApp.settings.none')}
        noneLabel={t('crm.downloadApp.settings.none')}
        hint={hint}
        error={fieldState.error?.message}
        testID={`crm-channel-${name}`}
      />
      {picked && !picked.is_member ? (
        <StatusBox
          tone="warning"
          message={t('crm.downloadApp.settings.notMember', { vars: { name: picked.name } })}
          testID={`crm-channel-${name}-not-member`}
        />
      ) : null}
    </YStack>
  );
}

interface Props {
  /** The channels stored now; the form re-arms to them after every save. */
  initial: CrmAppChannelsValues;
  channels: readonly SlackChannel[];
  onSubmit: (values: CrmAppChannelsValues) => Promise<void>;
}

/** CRM Mobile App › Settings: the Slack channel each environment's build is published to. */
export function CrmAppChannelsForm({ initial, channels, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () =>
      formResolver<CrmAppChannelsValues>(
        makeCrmAppChannelsSchema(
          t,
          channels.map((channel) => channel.id),
        ),
      ),
    [t, channels],
  );
  const { control, handleSubmit, formState, reset } = useForm<
    CrmAppChannelsValues,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    any,
    CrmAppChannelsValues
  >({ defaultValues: initial, resolver, mode: 'onTouched' });

  // A load or a save brings the stored channels back: show those.
  useEffect(() => reset(initial), [initial, reset]);

  return (
    <YStack gap="$3" testID="crm-app-channels-form">
      <ChannelField
        control={control}
        name="production_channel"
        label={t('crm.downloadApp.settings.production')}
        hint={t('crm.downloadApp.settings.productionHint')}
        channels={channels}
      />
      <ChannelField
        control={control}
        name="staging_channel"
        label={t('crm.downloadApp.settings.staging')}
        hint={t('crm.downloadApp.settings.stagingHint')}
        channels={channels}
      />
      <DuncitButton
        label={t('crm.downloadApp.settings.save')}
        onPress={handleSubmit(onSubmit)}
        loading={formState.isSubmitting}
        fullWidth
        testID="crm-channels-save"
      />
    </YStack>
  );
}
