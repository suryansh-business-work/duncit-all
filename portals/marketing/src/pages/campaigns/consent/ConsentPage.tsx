import { useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Stack } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { PageHeader, QueryGuard, SectionCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import AddressLookupForm from './address-lookup-form';
import AskOnWhatsapp from './AskOnWhatsapp';
import ConsentStatus from './ConsentStatus';
import { ADDRESS_CONSENT, RECORD_ADDRESS_CONSENT, type AddressConsent, type AskedAddress, type RecordConsentInput } from './queries';
import RecordConsentForm from './record-consent-form';

/** Campaigns › Consent: has this address said yes to marketing, and writing down an answer given to the team. */
export default function ConsentPage() {
  const { t } = useTranslation();
  const [asked, setAsked] = useState<AskedAddress | null>(null);
  const { data, loading, error, refetch } = useQuery<{ addressConsent: AddressConsent }>(ADDRESS_CONSENT, {
    variables: asked ?? undefined,
    skip: !asked,
    fetchPolicy: 'cache-and-network',
  });
  const [record, saving] = useMutation(RECORD_ADDRESS_CONSENT);
  const consent = data?.addressConsent;

  const lookUp = (next: AskedAddress) => {
    saving.reset();
    setAsked(next);
  };

  const save = async (input: RecordConsentInput): Promise<boolean> => {
    const result = await record({ variables: { input } }).catch(() => null);
    if (!result?.data) return false;
    notifySuccess(t('marketing.campaigns.consent.saved'));
    await refetch();
    return true;
  };

  return (
    <Stack spacing={2} data-testid="consent-page">
      <PageHeader title={t('marketing.campaigns.consent.title')} subtitle={t('marketing.campaigns.consent.subtitle')} />
      <SectionCard title={t('marketing.campaigns.consent.lookUpTitle')}>
        <AddressLookupForm busy={loading} errorMessage={null} onSubmit={lookUp} />
      </SectionCard>
      {asked && (
        <QueryGuard loading={loading && !consent} error={error} errorText={error && parseApiError(error, t('marketing.campaigns.consent.loadFailed'))}>
          {() =>
            consent && (
              <Stack spacing={2}>
                <SectionCard title={t('marketing.campaigns.consent.onRecord')}>
                  <ConsentStatus consent={consent} />
                </SectionCard>
                <SectionCard title={t('marketing.campaigns.consent.record')}>
                  <RecordConsentForm
                    key={`${asked.channel}-${asked.address}`}
                    asked={asked}
                    blocked={consent.opted_out || consent.do_not_campaign}
                    busy={saving.loading}
                    errorMessage={saving.error ? parseApiError(saving.error, t('marketing.campaigns.consent.saveFailed')) : null}
                    onSubmit={save}
                  />
                </SectionCard>
              </Stack>
            )
          }
        </QueryGuard>
      )}
      <SectionCard title={t('marketing.campaigns.consent.ask.title')}>
        <AskOnWhatsapp />
      </SectionCard>
    </Stack>
  );
}
