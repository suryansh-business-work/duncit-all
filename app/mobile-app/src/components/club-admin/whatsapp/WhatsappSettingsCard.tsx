import { useMemo } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Spinner, Text } from 'tamagui';
import { toClubWaSettingsForm } from '@duncit/forms/schemas';

import { NoticeCard } from '@/components/attendance/NoticeCard';
import { LoadErrorNotice } from '@/components/club-admin/LoadErrorNotice';
import type { useClubWhatsappSettings } from '@/hooks/useClubWhatsappSettings';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { toSettingsBoxes } from './clubWhatsapp.convert';
import { WhatsappSection } from './WhatsappSection';
import { WhatsappSettingsForm } from './WhatsappSettingsForm';

interface Props {
  state: ReturnType<typeof useClubWhatsappSettings>;
}

/** "WhatsApp integration & automation": the settings form once the club's settings are read, and the saved line. */
export function WhatsappSettingsCard({ state }: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();
  const { settings } = state;
  const initial = useMemo(
    () => (settings ? toSettingsBoxes(toClubWaSettingsForm(settings)) : null),
    [settings],
  );

  return (
    <WhatsappSection
      icon={<MaterialCommunityIcons name="whatsapp" size={22} color={primary} />}
      title={t('directory.clubs.whatsapp.title')}
      testID="club-wa-settings-card"
    >
      <Text fontSize={13} color="$muted">
        {t('directory.clubs.whatsapp.subtitle')}
      </Text>
      {state.isLoading ? (
        <Spinner
          role="progressbar"
          aria-label={t('mweb.a11y.loading')}
          testID="club-wa-settings-loading"
          color="$primary"
        />
      ) : null}
      {state.error ? (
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
          onSave={state.save}
        />
      ) : null}
      {state.saved ? (
        <NoticeCard
          tone="success"
          title={t('directory.clubs.whatsapp.saved')}
          testID="club-wa-saved"
        />
      ) : null}
    </WhatsappSection>
  );
}
