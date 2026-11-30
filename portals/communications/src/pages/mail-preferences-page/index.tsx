import { Box, Stack, Typography } from '@mui/material';
import { DuncitTabs, tabPanelProps, useTabParam, type DuncitTabItem } from '@duncit/tabs';
import { useTranslation } from '@duncit/app-settings';
import EmailPreferences from './email/EmailPreferences';
import WhatsappPreferences from './whatsapp/WhatsappPreferences';

type ChannelTab = 'email' | 'whatsapp';

/** Emails > Mail Preferences — who switched which email or WhatsApp messages off or back on. */
export default function MailPreferencesPage() {
  const { t } = useTranslation();
  const items: DuncitTabItem<ChannelTab>[] = [
    { value: 'email', label: t('mailPreference.analytics.channelEmail') },
    { value: 'whatsapp', label: t('mailPreference.analytics.channelWhatsapp') },
  ];
  const tabs = useTabParam<ChannelTab>({ items, fallback: 'email' });

  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h5" sx={{ fontWeight: 700 }}>
        {t('mailPreference.analytics.title')}
      </Typography>
      <DuncitTabs {...tabs} idPrefix="mail-preferences" />
      <Box {...tabPanelProps('mail-preferences', tabs.value)}>{tabs.value === 'email' ? <EmailPreferences /> : <WhatsappPreferences />}</Box>
    </Stack>
  );
}
