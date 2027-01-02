import { useState } from 'react';
import { Linking } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { VenueGoogleState } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { fireAndForget } from '@/utils/fire-and-forget';

import { ActionError } from '../../devices/LoadStates';
import { useVenueSmartAction } from '../../devices/useVenueSmartAction';
import type { VenueSmartLoad } from '../../devices/useVenueSmartLoad';
import {
  VenueSmartReputationConnectUrlDocument,
  VenueSmartReputationDisconnectDocument,
} from '../mutations';
import { HelpLine, SectionCard } from '../parts';
import type { GoogleStatus } from '../useReputation';
import { GoogleLocationPicker } from './GoogleLocationPicker';

const AUTH = { auth: true } as const;

/** The account, location and last check of a linked profile, each only when Google gave it. */
function LinkedDetails({ status }: Readonly<{ status: GoogleStatus }>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  const rows = [
    { label: t('venueReputation.google.account'), value: status.google_email },
    { label: t('venueReputation.google.location'), value: status.location_title },
  ].filter((row) => row.value);
  return (
    <YStack gap={4}>
      {rows.map((row) => (
        <XStack
          key={row.label}
          accessible
          aria-label={`${row.label}: ${row.value}`}
          justifyContent="space-between"
          gap={12}
        >
          <Text fontSize={13} color="$muted">
            {row.label}
          </Text>
          <Text flexShrink={1} textAlign="right" fontSize={13} fontWeight="600" color="$color">
            {row.value}
          </Text>
        </XStack>
      ))}
      {status.last_sync_at ? (
        <HelpLine
          text={t('venueReputation.google.lastSync', {
            vars: { date: fmt.formatDateTime(status.last_sync_at) },
          })}
        />
      ) : null}
    </YStack>
  );
}

/**
 * Where the venue's Google Business Profile link stands, and what to do next:
 * Connect (Google's sign-in opens in the browser and returns to Duncit), pick
 * the location, try again, or Disconnect after a confirmation.
 */
export function GooglePanel({
  venueId,
  status,
  data,
}: Readonly<{ venueId: string; status: VenueSmartLoad<GoogleStatus>; data: GoogleStatus }>) {
  const { t } = useTranslation();
  const { accent } = useThemeColors();
  const [confirming, setConfirming] = useState(false);
  const action = useVenueSmartAction('googleConnection', t('venueReputation.google.failed'));
  const { state, oauth_ready: oauthReady, location_chosen: chosen } = data;
  const linked = state !== VenueGoogleState.NotConnected;
  const needsSignIn = !linked || state === VenueGoogleState.AuthorizationExpired;

  const connect = async () => {
    const answer = await action.run(() =>
      graphqlRequest(VenueSmartReputationConnectUrlDocument, { venue_id: venueId }, AUTH),
    );
    if (answer) await action.run(() => Linking.openURL(answer.venueGoogleConnectUrl));
  };
  const disconnect = async () => {
    const answer = await action.run(() =>
      graphqlRequest(VenueSmartReputationDisconnectDocument, { venue_id: venueId }, AUTH),
    );
    setConfirming(false);
    if (answer) status.setData(answer.disconnectVenueGoogle);
  };

  return (
    <SectionCard title={t(`venueReputation.google.states.${state}`)} testID="reputation-google">
      <HelpLine testID="reputation-google-help" text={t(`venueReputation.google.help.${state}`)} />
      {linked ? <LinkedDetails status={data} /> : null}
      {needsSignIn && !oauthReady ? (
        <HelpLine
          testID="reputation-google-not-ready"
          text={t('venueReputation.google.notReady')}
        />
      ) : null}
      <YStack gap={8}>
        {needsSignIn && oauthReady ? (
          <DuncitButton
            testID="reputation-google-connect"
            label={t(
              linked ? 'venueReputation.google.reconnect' : 'venueReputation.google.connect',
            )}
            loading={action.busy}
            disabled={action.busy}
            fullWidth
            onPress={() => fireAndForget(connect())}
          />
        ) : null}
        <XStack flexWrap="wrap" gap={8}>
          <YStack flexGrow={1}>
            <DuncitButton
              testID="reputation-google-refresh"
              label={t('venueReputation.google.refresh')}
              variant="soft"
              tone="neutral"
              icon={<MaterialIcons name="refresh" size={18} color={accent} />}
              fullWidth
              disabled={status.retrying}
              onPress={status.retry}
            />
          </YStack>
          {linked ? (
            <YStack flexGrow={1}>
              <DuncitButton
                testID="reputation-google-disconnect"
                label={t('venueReputation.google.disconnect')}
                variant="outline"
                tone="danger"
                fullWidth
                onPress={() => setConfirming(true)}
              />
            </YStack>
          ) : null}
        </XStack>
      </YStack>
      <ActionError message={action.error} testID="reputation-google-error" />
      {state === VenueGoogleState.Connected && !chosen ? (
        <GoogleLocationPicker venueId={venueId} onChosen={status.setData} />
      ) : null}
      <HelpLine text={t('venueReputation.google.notEndorsed')} />
      <ConfirmDialog
        open={confirming}
        testID="reputation-google-disconnect-confirm"
        title={t('venueReputation.google.disconnectTitle')}
        message={t('venueReputation.google.disconnectText')}
        confirmLabel={t('venueReputation.google.disconnect')}
        cancelLabel={t('venueReputation.common.cancel')}
        destructive
        busy={action.busy}
        onConfirm={() => fireAndForget(disconnect())}
        onCancel={() => setConfirming(false)}
      />
    </SectionCard>
  );
}
