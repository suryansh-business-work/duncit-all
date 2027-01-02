import { formResolver } from '../../utils/form-resolver';
import { useForm } from 'react-hook-form';
import { Text, XStack, YStack } from 'tamagui';
import {
  PASSWORD_RECOVERY_CHANNELS,
  type ContactDraft,
  type PasswordRecoveryChannel,
  type PasswordRecoveryLabels,
} from '@duncit/utils';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { FormTextField } from '@/components/FormTextField';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CountryCodeField } from '@/forms/components/CountryCodeField';
import {
  makeRecoveryLookupSchema,
  type RecoveryLookupValues,
} from '@/forms/password-recovery/password-recovery.types';
import { useTranslation } from '@/hooks/useTranslation';
import { hitSlopFor } from '@/utils/hit-slop';

interface ToggleProps {
  channel: PasswordRecoveryChannel;
  labels: PasswordRecoveryLabels;
  onChannel: (channel: PasswordRecoveryChannel) => void;
}

/**
 * The Email | Phone picker as a segmented pill: a surface track, the chosen
 * half filled green — the sign-in password step draws the same. mWeb:
 * CHANNEL_TABS_SX on DuncitTabs. Hoisted, never nested (S6478).
 */
function ChannelToggle({ channel, labels, onChannel }: Readonly<ToggleProps>) {
  return (
    <XStack
      role="tablist"
      gap={4}
      padding={4}
      borderRadius={999}
      borderWidth={1}
      borderColor="$cardBorder"
      backgroundColor="$surface"
    >
      {PASSWORD_RECOVERY_CHANNELS.map((value) => {
        const active = value === channel;
        return (
          <XStack
            hitSlop={hitSlopFor(40)}
            key={value}
            testID={`recovery-channel-${value}`}
            role="tab"
            aria-label={labels.channel(value).name}
            aria-selected={active}
            tabIndex={0}
            onPress={() => onChannel(value)}
            pressStyle={PRESS_STYLE.inline}
            flex={1}
            height={40}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            backgroundColor={active ? '$primary' : 'transparent'}
          >
            <Text fontSize={14} fontWeight="600" color={active ? '$onPrimary' : '$color'}>
              {labels.channel(value).name}
            </Text>
          </XStack>
        );
      })}
    </XStack>
  );
}

interface Props {
  channel: PasswordRecoveryChannel;
  labels: PasswordRecoveryLabels;
  defaultValues: ContactDraft;
  busy: boolean;
  /** True when the destination typed has no account behind it. */
  notFound: boolean;
  /** True when the account exists but nothing could carry its code. */
  notSent: boolean;
  onChannel: (channel: PasswordRecoveryChannel) => void;
  onSend: (draft: ContactDraft) => void;
}

/**
 * Step one: where should the code go? Tamagui twin of mWeb's
 * <RecoveryChannelStep/>.
 *
 * The screen REMOUNTS this per channel, because the two channels validate
 * different boxes — a resolver swapped underneath a live form leaves the
 * previous channel's errors on fields the person can no longer see.
 */
export function RecoveryChannelStep({
  channel,
  labels,
  defaultValues,
  busy,
  notFound,
  notSent,
  onChannel,
  onSend,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const copy = labels.channel(channel);
  const {
    control,
    handleSubmit,
    formState: { isValid },
  } = useForm<RecoveryLookupValues, any, RecoveryLookupValues>({
    defaultValues,
    resolver: formResolver<RecoveryLookupValues>(makeRecoveryLookupSchema(channel, t)),
    mode: 'onChange',
  });

  const submit = handleSubmit(onSend);

  return (
    <YStack gap={16}>
      <ChannelToggle channel={channel} labels={labels} onChannel={onChannel} />

      <Text fontSize={14} color="$muted">
        {copy.hint}
      </Text>

      {channel === 'PHONE' ? (
        <XStack gap={12} alignItems="flex-end">
          <YStack width={120}>
            <CountryCodeField
              control={control}
              name="extension"
              label={t('mweb.common.code')}
              testID="recovery-code"
            />
          </YStack>
          <YStack flex={1}>
            <FormTextField
              control={control}
              name="number"
              label={copy.fieldLabel}
              placeholder={copy.placeholder}
              keyboardType="phone-pad"
              autoComplete="tel-national"
              textContentType="telephoneNumber"
              digitsOnly
              maxLength={15}
              required
            />
          </YStack>
        </XStack>
      ) : (
        <FormTextField
          control={control}
          name="email"
          label={copy.fieldLabel}
          placeholder={copy.placeholder}
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          textContentType="emailAddress"
          required
        />
      )}

      {notFound ? (
        <Text fontSize={13} color="$danger" testID="recovery-not-found" role="alert">
          {labels.notFound}
        </Text>
      ) : null}

      {notSent ? (
        <Text fontSize={13} color="$danger" testID="recovery-not-sent" role="alert">
          {labels.notSent}
        </Text>
      ) : null}

      <PrimaryButton
        testID="recovery-send-code"
        label={busy ? labels.sending : labels.sendCode}
        loading={busy}
        disabled={busy || !isValid}
        onPress={submit}
      />
    </YStack>
  );
}
