import { useMemo, type ReactNode } from 'react';
import { Spinner, Text, YStack } from 'tamagui';
import { isClubWaFormView, toClubWaSettingsForm, type ClubWaView } from '@duncit/forms/schemas';

import { NoticeCard } from '@/components/attendance/NoticeCard';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import type { useClubWhatsappSettings } from '@/hooks/useClubWhatsappSettings';
import { useTranslation } from '@/hooks/useTranslation';
import { toSettingsBoxes } from './clubWhatsapp.convert';
import { WhatsappSettingsForm } from './WhatsappSettingsForm';

interface Props {
  state: ReturnType<typeof useClubWhatsappSettings>;
  view: ClubWaView | null;
  onView: (view: ClubWaView | null) => void;
  /** The hub's other rows, kept on screen even when the settings cannot be read. */
  extra: ReactNode;
}

/** "WhatsApp integration & automation": the settings form once the club's settings are read, and the saved line. */
export function WhatsappSettingsCard({ state, view, onView, extra }: Readonly<Props>) {
  const { t } = useTranslation();
  const { settings } = state;
  const shown = isClubWaFormView(view);
  const initial = useMemo(
    () => (settings ? toSettingsBoxes(toClubWaSettingsForm(settings)) : null),
    [settings],
  );

  return (
    <YStack gap={12} testID="club-wa-settings-card">
      {view === null ? (
        <>
          <Text role="heading" aria-level={2} fontSize={20} fontWeight="700" color="$color">
            {t('directory.clubs.whatsapp.title')}
          </Text>
          <Text fontSize={13} color="$muted">
            {t('directory.clubs.whatsapp.subtitle')}
          </Text>
        </>
      ) : null}
      {shown && state.isLoading ? (
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          testID="club-wa-settings-loading"
          color="$primary"
        />
      ) : null}
      {shown && state.error ? (
        <LoadErrorNotice
          testID="club-wa-settings-load-error"
          message={state.error}
          onRetry={() => {
            state.refetch().catch(() => undefined);
          }}
        />
      ) : null}
      {initial ? (
        // A save remounts the form on what the server kept.
        <WhatsappSettingsForm
          key={settings?.updated_at ?? 'new'}
          initial={initial}
          choices={state.choices}
          busy={state.busy}
          view={view}
          onView={onView}
          extra={extra}
          onSave={state.save}
        />
      ) : null}
      {!initial && view === null ? extra : null}
      {shown && state.saved ? (
        <NoticeCard
          tone="success"
          title={t('directory.clubs.whatsapp.saved')}
          testID="club-wa-saved"
        />
      ) : null}
    </YStack>
  );
}
