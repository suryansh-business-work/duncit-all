import { useState } from 'react';
import type { CrmCallProvider } from '@duncit/utils';

import {
  CrmAppCarrierEntriesDocument,
  CrmAppCreateCarrierEntryDocument,
  CrmAppEnvAccessStatusDocument,
  CrmAppRequestEnvAccessCodeDocument,
  CrmAppTestCarrierEntryDocument,
  CrmAppUpdateCarrierEntryDocument,
  CrmAppVerifyEnvAccessCodeDocument,
} from '@/graphql/twilio';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useOtpTimer } from '@/hooks/useOtpTimer';
import type { Translate } from '@/i18n/fallback';
import { gqlRequest } from '@/services/graphql.client';
import {
  CARRIER_COPY,
  carrierConfigPairs,
  pickCarrierEntry,
  type CarrierValues,
} from './twilioConfig';

const NO_VARS = {};

export interface CodeChallenge {
  id: string;
  sentTo: string;
}

/**
 * One carrier's settings flow (Twilio or Vobiz) on the Tech portal's own
 * operations: is this session unlocked (the root admin's emailed code), email
 * and check a code, read the carrier's entry, save it (update, or create the
 * default when there is none), and test it. Every rule is the server's.
 */
export function useTwilioSetup(t: Translate, provider: CrmCallProvider = 'TWILIO') {
  const fallbackError = t('crmApp.common.loadFailed');
  const status = useGqlQuery(CrmAppEnvAccessStatusDocument, NO_VARS, { fallbackError });
  const unlocked = status.data?.envAccessStatus.unlocked ?? false;
  const entries = useGqlQuery(
    CrmAppCarrierEntriesDocument,
    { category: provider },
    { fallbackError, skip: !unlocked },
  );
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);
  const timer = useOtpTimer();
  const entry = pickCarrierEntry(entries.data?.envEntries);

  const requestCode = async () => {
    try {
      const { requestEnvAccessCode: issued } = await gqlRequest(CrmAppRequestEnvAccessCodeDocument);
      timer.sent(issued);
      setChallenge({ id: issued.challenge_id, sentTo: issued.sent_to });
    } catch (err) {
      timer.refused(err);
      throw err;
    }
  };

  const verify = async (code: string) => {
    if (!challenge) return;
    await gqlRequest(CrmAppVerifyEnvAccessCodeDocument, { challengeId: challenge.id, code });
    await status.refetch();
  };

  /** Saves and returns the entry's id. */
  const save = async (values: CarrierValues): Promise<string> => {
    const config = carrierConfigPairs(provider, values);
    if (entry) {
      await gqlRequest(CrmAppUpdateCarrierEntryDocument, { id: entry.id, input: { config } });
      await entries.refetch();
      return entry.id;
    }
    const { createEnvEntry } = await gqlRequest(CrmAppCreateCarrierEntryDocument, {
      input: {
        name: t(CARRIER_COPY[provider].title),
        category: provider,
        is_default: true,
        is_active: true,
        config,
      },
    });
    await entries.refetch();
    return createEnvEntry.id;
  };

  const test = async (id: string) => {
    const { testEnvEntry } = await gqlRequest(CrmAppTestCarrierEntryDocument, { id });
    return testEnvEntry;
  };

  return {
    status,
    unlocked,
    sentTo: challenge?.sentTo ?? status.data?.envAccessStatus.sent_to ?? '',
    challenge,
    timer,
    entries,
    entry,
    requestCode,
    verify,
    save,
    test,
  };
}
