import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import CampaignIcon from '@mui/icons-material/Campaign';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { QueryGuard, SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import ClubWhatsappHub from './ClubWhatsappHub';
import CommunicationsTable from './CommunicationsTable';
import PreviewCard from './PreviewCard';
import StatusCard from './StatusCard';
import { FollowerMessageCard } from './follower-message';
import HubLinks from './hub/HubLinks';
import type { ClubWhatsappNav } from './hub/nav';
import { CLUB_WHATSAPP_GROUP_CHOICES, CLUB_WHATSAPP_PREVIEW, CLUB_WHATSAPP_SETTINGS, SAVE_CLUB_WHATSAPP_SETTINGS, type WhatsappSettingsInput } from './queries';
import { WhatsappSettingsForm, toSettingsForm } from './settings';

/**
 * A club's WhatsApp integration & automation: the settings, a live preview
 * with a test, what is waiting or failed, and the log. Shown to club writers
 * and the club's own admins; the server checks that on every call. With `nav`
 * it is a hub with pages (mWeb); without, one page of cards (the consoles).
 */
export default function ClubWhatsappPanel({ clubId, nav }: Readonly<{ clubId: string; nav?: ClubWhatsappNav }>) {
  const { t } = useTranslation();
  const settingsQuery = useQuery(CLUB_WHATSAPP_SETTINGS, { variables: { clubId }, fetchPolicy: 'cache-and-network' });
  const choicesQuery = useQuery(CLUB_WHATSAPP_GROUP_CHOICES, { variables: { clubId }, fetchPolicy: 'cache-and-network' });
  const [save, { loading: saving }] = useMutation(SAVE_CLUB_WHATSAPP_SETTINGS, { refetchQueries: [{ query: CLUB_WHATSAPP_PREVIEW, variables: { clubId } }] });
  const [saved, setSaved] = useState(false);
  const settings = settingsQuery.data?.clubWhatsappSettings;
  const initial = useMemo(() => (settings ? toSettingsForm(settings) : null), [settings]);
  // A new save remounts the form on what the server kept.
  const formKey = settings?.updated_at ?? 'new';

  const onSave = async (input: WhatsappSettingsInput) => {
    setSaved(false);
    await save({ variables: { clubId, input } });
    setSaved(true);
  };

  const links = nav && <HubLinks clubId={clubId} canWrite={Boolean(settings)} onOpen={nav.open} />;
  const form = (
    <QueryGuard loading={!settings && settingsQuery.loading} error={settings ? undefined : settingsQuery.error} errorText={settingsQuery.error && parseApiError(settingsQuery.error)}>
      {initial && <WhatsappSettingsForm key={formKey} initial={initial} choices={choicesQuery.data?.clubWhatsappGroupChoices ?? []} busy={saving} onSave={onSave} nav={nav} extra={links} />}
    </QueryGuard>
  );

  if (nav) return <ClubWhatsappHub clubId={clubId} nav={nav} settings={settings} form={form} links={links} saved={saved} />;

  return (
    <Stack spacing={3} data-testid="club-whatsapp-panel">
      <SectionCard icon={<WhatsAppIcon color="primary" />} title={t('directory.clubs.whatsapp.title')}>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
          {t('directory.clubs.whatsapp.subtitle')}
        </Typography>
        {form}
        {saved && (
          <Alert severity="success" sx={{ mt: 2 }}>
            {t('directory.clubs.whatsapp.saved')}
          </Alert>
        )}
      </SectionCard>
      <PreviewCard clubId={clubId} canTest={(settings?.destinations.length ?? 0) > 0} />
      <StatusCard clubId={clubId} />
      {settings && (
        <SectionCard icon={<CampaignIcon color="primary" />} title={t('directory.clubs.whatsapp.message.title')}>
          <FollowerMessageCard clubId={clubId} lastSentAt={settings.last_follower_message_at} />
        </SectionCard>
      )}
      <SectionCard icon={<WhatsAppIcon color="primary" />} title={t('directory.clubs.whatsapp.logTitle')}>
        <CommunicationsTable clubId={clubId} />
      </SectionCard>
    </Stack>
  );
}
