import { useState } from 'react';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { AuthMessagesCard, OptOutReasonCard } from '@/components/comm-preference';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AddContactButton } from '@/components/contact-change/AddContactButton';
import { DetailSkeleton } from '@/components/Skeleton';
import { StackScreen } from '@/components/StackScreen';
import { MailPreferenceBulkButton, MailPreferenceSection } from '@/components/mail-preference';
import { useMailPreferences } from '@/hooks/useMailPreferences';
import { useTranslation } from '@/hooks/useTranslation';
import { RefreshScrollView } from '@/components/PullToRefresh';
import { useMeStore } from '@/stores/me.store';

/**
 * Mail Preference — RN twin of mWeb's MailPreferencePage (rule 27): every kind
 * of email Duncit sends, which ones this person still wants, and which ones
 * arrive whatever they choose.
 *
 * The app shows the SIGNED-IN half only. The one-click unsubscribe link in an
 * email opens a browser, and that is mWeb's `/unsubscribe` — there is nothing
 * for a second copy of it to do here.
 */
export function MailPreferenceScreen() {
  const { t } = useTranslation();
  const state = useMailPreferences();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const me = useMeStore((s) => s.data?.me ?? null);
  // A number-only account: there is nothing to prefer until it has an address.
  const needsEmail = Boolean(me) && !me?.email;

  const preference = state.preference;
  const optional = preference?.categories.filter((item) => !item.required) ?? [];
  const required = preference?.categories.filter((item) => item.required) ?? [];
  const allOff = optional.length > 0 && optional.every((item) => !item.enabled);
  // Hoisted out of the JSX so the branch sits at nesting zero (S3776) and the
  // body below stays a layout.
  const bulkLabel = allOff
    ? t('mailPreference.resubscribeAll')
    : t('mailPreference.unsubscribeAll');
  // An opt-out is confirmed by email, so the saved line says so (S3776: the
  // branch sits at nesting zero rather than inside the JSX).
  const savedMessage = state.confirmationSent
    ? `${t('mailPreference.saved')} ${t('mailPreference.confirmationSent')}`
    : t('mailPreference.saved');
  const onBulkPress = () => {
    if (allOff) {
      state.setAll(true);
      return;
    }
    setConfirmOpen(true);
  };

  const bulkButton = (
    <MailPreferenceBulkButton
      label={bulkLabel}
      destructive={!allOff}
      disabled={state.busyCategory !== null}
      onPress={onBulkPress}
    />
  );

  const failed = state.loadFailed || !preference;
  const loaded = failed ? (
    <YStack
      flex={1}
      alignItems="center"
      justifyContent="center"
      padding={24}
      paddingHorizontal={spacing.screen}
    >
      <Text testID="mail-preference-error" role="alert" color="$muted">
        {t('mailPreference.loadFailed')}
      </Text>
    </YStack>
  ) : (
    <RefreshScrollView
      flex={1}
      contentContainerStyle={{
        padding: 16,
        paddingHorizontal: spacing.screen,
        gap: 16,
        paddingBottom: 32,
      }}
    >
      <Text fontSize={14} color="$muted">
        {t('mailPreference.subtitle', { vars: { email: preference.email } })}
      </Text>

      {state.saveFailed ? (
        <Text testID="mail-preference-save-error" role="alert" fontSize={12.5} color="$danger">
          {t('mailPreference.saveFailed')}
        </Text>
      ) : null}
      {state.saved && !state.saveFailed ? (
        <Text testID="mail-preference-saved" role="status" fontSize={12.5} color="$success">
          {savedMessage}
        </Text>
      ) : null}

      <OptOutReasonCard state={state.reason} />

      <AuthMessagesCard channel="EMAIL" />

      <MailPreferenceSection
        heading={t('mailPreference.optionalHeading')}
        items={optional}
        busyCategory={state.busyCategory}
        onChange={state.setCategory}
        footer={bulkButton}
      />

      <MailPreferenceSection
        heading={t('mailPreference.requiredHeading')}
        hint={t('mailPreference.requiredHint')}
        items={required}
        busyCategory={state.busyCategory}
        onChange={state.setCategory}
      />
    </RefreshScrollView>
  );

  const addEmail = (
    <YStack
      testID="mail-preference-no-email"
      paddingVertical={16}
      paddingHorizontal={spacing.screen}
      gap={12}
    >
      <Text fontSize={14} color="$muted">
        {t('mweb.profile.addEmailHint')}
      </Text>
      <AddContactButton
        testID="mail-preference-add-email"
        channel="EMAIL"
        label={t('mweb.profile.addEmail')}
        onAdded={state.refetch}
      />
    </YStack>
  );
  const body = needsEmail ? addEmail : loaded;

  return (
    <StackScreen title={t('mailPreference.title')} testID="mail-preference-screen">
      {state.isLoading ? <DetailSkeleton testID="mail-preference-loading" /> : body}

      <ConfirmDialog
        open={confirmOpen}
        testID="mail-preference-confirm"
        title={t('mailPreference.unsubscribeAllTitle')}
        message={t('mailPreference.unsubscribeAllMessage')}
        confirmLabel={t('mailPreference.unsubscribeAll')}
        destructive
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          state.setAll(false);
        }}
      />
    </StackScreen>
  );
}
