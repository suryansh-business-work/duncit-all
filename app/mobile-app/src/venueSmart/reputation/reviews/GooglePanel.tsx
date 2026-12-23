import { useState } from 'react';
import { Linking } from 'react-native';
import { XStack, YStack } from 'tamagui';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DuncitButton } from '@/components/DuncitButton';
import { VenueGoogleState } from '@/generated/graphql/graphql';
import { useDateFormat } from '@/hooks/useDateFormat';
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
  const lines = [
    status.google_email ? `${t('venueReputation.google.account')}: ${status.google_email}` : '',
    status.location_title
      ? `${t('venueReputation.google.location')}: ${status.location_title}`
      : '',
    status.last_sync_at
      ? t('venueReputation.google.lastSync', {
          vars: { date: fmt.formatDateTime(status.last_sync_at) },
        })
      : '',
  ].filter(Boolean);
  return (
    <YStack gap={2}>
      {lines.map((line) => (
        <HelpLine key={line} text={line} />
      ))}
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
      <XStack flexWrap="wrap" gap={8}>
        {needsSignIn && oauthReady ? (
          <DuncitButton
            testID="reputation-google-connect"
            label={t(
              linked ? 'venueReputation.google.reconnect' : 'venueReputation.google.connect',
            )}
            loading={action.busy}
            disabled={action.busy}
            onPress={() => fireAndForget(connect())}
          />
        ) : null}
        <DuncitButton
          testID="reputation-google-refresh"
          label={t('venueReputation.google.refresh')}
          variant="outline"
          disabled={status.retrying}
          onPress={status.retry}
        />
        {linked ? (
          <DuncitButton
            testID="reputation-google-disconnect"
            label={t('venueReputation.google.disconnect')}
            variant="soft"
            tone="danger"
            onPress={() => setConfirming(true)}
          />
        ) : null}
      </XStack>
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
