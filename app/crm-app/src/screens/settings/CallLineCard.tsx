import { Separator, Text, YStack } from 'tamagui';

import { Card } from '@/components/Card';
import { StateView } from '@/components/StateView';
import type { CallProviderSetup, CallSetup } from '@/features/calls/callLine';
import { CrmAppCallSetupDocument } from '@/graphql/call';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useTranslation } from '@/hooks/useTranslation';
import { CarrierLine, Row } from './CarrierLine';

/** Every carrier; a server older than carriers describes only Twilio, at the top level. */
function carriersOf(setup: CallSetup): readonly CallProviderSetup[] {
  if (setup.providers?.length) return setup.providers;
  return [
    {
      provider: setup.provider ?? 'TWILIO',
      configured: setup.configured,
      missing: setup.missing,
      from_number: setup.from_number,
      recording_enabled: setup.recording_enabled,
      live_transcription: setup.live_transcription,
    },
  ];
}

/**
 * Recorded calls: the CRM call line (the carrier rings this phone and joins
 * the contact in), each carrier — Twilio and Vobiz — with whether it is set
 * up, its number, whether its calls are recorded and transcribed and its own
 * settings, and the phone rung for you — the setup the portal's call window reads.
 */
export function CallLineCard() {
  const { t } = useTranslation();
  const { data, loading, error, refetch } = useGqlQuery(
    CrmAppCallSetupDocument,
    {},
    { fallbackError: t('crmApp.common.loadFailed') },
  );
  const setup = data?.crmCallSetup;
  const carriers = setup ? carriersOf(setup) : [];
  return (
    <Card title={t('crmApp.settings.callLine')} testID="settings-call-line">
      <Text color="$muted" fontSize="$2">
        {t('crmApp.settings.callLineHint')}
      </Text>
      {setup ? (
        <YStack gap="$3">
          {carriers.map((carrier, index) => (
            <YStack key={carrier.provider} gap="$3">
              {index > 0 ? <Separator borderColor="$borderColor" /> : null}
              <CarrierLine
                carrier={carrier}
                isDefault={carriers.length > 1 && carrier.provider === setup.provider}
                canConfigure={setup.can_configure}
              />
            </YStack>
          ))}
          <Row
            label={t('crm.call.agentLabel')}
            value={setup.agent_number || t('crmApp.common.dash')}
          />
        </YStack>
      ) : (
        <StateView loading={loading} error={error} onRetry={refetch} inline />
      )}
    </Card>
  );
}
