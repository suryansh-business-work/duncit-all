import ChatIcon from '@mui/icons-material/Chat';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { Box, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import SectionHeader from '../../components/SectionHeader';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  club: any;
}

/** The club's WhatsApp community and group chat, under Connect. */
export default function ClubSocialLinks({ club }: Readonly<Props>) {
  const { t } = useTranslation();
  const social = [
    { key: 'community', label: t('mweb.common.community'), href: club.club_whats_app_community_link, icon: <WhatsAppIcon /> },
    { key: 'group', label: t('mweb.common.groupChat'), href: club.club_whats_app_group_link, icon: <ChatIcon /> },
  ].filter((item) => item.href);

  if (social.length === 0) return null;

  return (
    <Box data-testid="club-social-links">
      <SectionHeader testId="club-social-header" title={t('mweb.clubDetails.connect')} />
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 1.25 }}>
        {social.map((item) => (
          <DuncitButton
            key={item.key}
            data-testid={`club-chat-${item.key}`}
            startIcon={item.icon}
            component="a"
            href={item.href}
            target="_blank"
            rel="noreferrer"
            sx={{ bgcolor: 'action.hover', color: 'text.primary', px: 2.5 }}
          >
            {item.label}
          </DuncitButton>
        ))}
      </Stack>
    </Box>
  );
}
