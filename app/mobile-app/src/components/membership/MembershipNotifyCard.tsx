import { useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { AddContactButton } from '@/components/contact-change/AddContactButton';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { MobileSubscribeMembershipNewsDocument } from '@/graphql/membership';
import { graphqlRequest } from '@/services/graphql.client';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** The notify-me card — RN twin of mWeb's <NotifyCard/>. The address is shown
 * read-only because the server stamps it from the profile; a typed one would
 * be ignored. An account with no address adds one right here. */
export function MembershipNotifyCard({
  email,
  subscribed,
}: Readonly<{ email: string; subscribed: boolean }>) {
  const { t } = useTranslation();
  const { accent, success } = useThemeColors();
  const [isDone, setIsDone] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isOnList = subscribed || isDone;

  const onSubscribe = () => {
    setHasFailed(false);
    setIsSubmitting(true);
    graphqlRequest(MobileSubscribeMembershipNewsDocument, {}, { auth: true })
      .then(() => setIsDone(true))
      .catch(() => setHasFailed(true))
      .finally(() => setIsSubmitting(false));
  };

  if (isOnList) {
    return (
      <SurfaceCard
        testID="membership-notify-done"
        marginHorizontal={16}
        gap={12}
        alignItems="center"
      >
        <YStack
          width={40}
          height={40}
          borderRadius={20}
          alignItems="center"
          justifyContent="center"
          backgroundColor="$successSoft"
        >
          <MaterialIcons name="mark-email-read" size={20} color={success} />
        </YStack>
        <YStack gap={spacing.xs} alignItems="center">
          <Text role="heading" fontSize={17} fontWeight="600" color="$color" textAlign="center">
            {t('mweb.membership.notifyDone')}
          </Text>
          <Text fontSize={14} color="$muted" textAlign="center">
            {t('mweb.membership.notifyDoneBody')}
          </Text>
        </YStack>
      </SurfaceCard>
    );
  }

  const hasEmail = email.length > 0;

  return (
    <SurfaceCard testID="membership-notify-card" marginHorizontal={16} gap={16}>
      <XStack alignItems="center" gap={8}>
        <MaterialIcons name="notifications-active" size={20} color={accent} />
        <Text role="heading" flex={1} fontSize={17} fontWeight="600" color="$color">
          {t('mweb.membership.notifyTitle')}
        </Text>
      </XStack>

      {hasEmail ? (
        <YStack gap={8}>
          <Text fontSize={12} fontWeight="600" color="$muted">
            {t('mweb.membership.notifyEmailLabel')}
          </Text>
          <YStack
            paddingHorizontal={12}
            height={48}
            justifyContent="center"
            borderRadius={14}
            borderWidth={1}
            borderColor="$borderColor"
            backgroundColor="$soft"
          >
            <Text fontSize={14} color="$color" numberOfLines={1}>
              {email}
            </Text>
          </YStack>
          <Text fontSize={12} color="$muted">
            {t('mweb.membership.notifyEmailHint')}
          </Text>
        </YStack>
      ) : (
        <Text fontSize={13} color="$muted">
          {t('mweb.membership.notifyNoEmail')}
        </Text>
      )}

      {hasFailed ? (
        <Text testID="membership-notify-error" role="alert" fontSize={13} color="$danger">
          {t('mweb.membership.notifyError')}
        </Text>
      ) : null}

      {hasEmail ? (
        <PrimaryButton
          testID="membership-notify-cta"
          label={
            isSubmitting ? t('mweb.membership.notifySubmitting') : t('mweb.membership.notifyCta')
          }
          loading={isSubmitting}
          onPress={onSubscribe}
        />
      ) : (
        <AddContactButton
          testID="membership-notify-add-email"
          channel="EMAIL"
          label={t('mweb.profile.addEmail')}
        />
      )}
    </SurfaceCard>
  );
}
