import { useCallback, useState } from 'react';
import type { ClubWaSettingsInput, ClubWaSettingsSource } from '@duncit/forms/schemas';

import {
  toSaveInput,
  toSettingsSource,
  type ClubWhatsappGroupChoice,
} from '@/components/club-admin/whatsapp/clubWhatsapp.convert';
import {
  ClubWhatsappGroupChoicesDocument,
  ClubWhatsappSettingsDocument,
  SaveClubWhatsappSettingsDocument,
} from '@/graphql/club-whatsapp';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { useReloadableQuery } from './useReloadableQuery';

/**
 * A club's WhatsApp settings and the groups it may post to — the twin of the
 * MUI panel's two reads and its save (rule 27). `save` resolves once the
 * server kept the settings and REJECTS on failure, so the form can say why
 * beside its Save button; `version` moves on every save, which is what remounts
 * the form and re-reads the live preview, as the MUI panel's refetch does.
 */
export function useClubWhatsappSettings(clubId: string, genericError: string) {
  const [settings, setSettings] = useState<ClubWaSettingsSource | null>(null);
  const [choices, setChoices] = useState<ClubWhatsappGroupChoice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [version, setVersion] = useState(0);

  const load = useCallback(async () => {
    setError(null);
    const [settingsRes, choicesRes] = await Promise.all([
      graphqlRequest(ClubWhatsappSettingsDocument, { clubId }, { auth: true }),
      graphqlRequest(ClubWhatsappGroupChoicesDocument, { clubId }, { auth: true }),
    ]);
    setSettings(toSettingsSource(settingsRes.clubWhatsappSettings));
    setChoices(choicesRes.clubWhatsappGroupChoices);
  }, [clubId]);

  const { isLoading, refetch } = useReloadableQuery(load, {
    onError: (failure) => setError(toErrorMessage(failure, genericError)),
  });

  const save = async (input: ClubWaSettingsInput): Promise<void> => {
    setSaved(false);
    setBusy(true);
    try {
      const res = await graphqlRequest(
        SaveClubWhatsappSettingsDocument,
        { clubId, input: toSaveInput(input) },
        { auth: true },
      );
      setSettings(toSettingsSource(res.saveClubWhatsappSettings));
      setSaved(true);
      setVersion((value) => value + 1);
    } finally {
      setBusy(false);
    }
  };

  return {
    settings,
    choices,
    // What is already on screen stays there while a pull re-reads it.
    isLoading: isLoading && !settings,
    error: settings ? null : error,
    refetch,
    busy,
    saved,
    version,
    save,
  };
}
