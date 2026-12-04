import { Box, Stack, Typography } from '@mui/material';
import GroupsIcon from '@mui/icons-material/Groups';
import { useTranslation } from '@duncit/shell';
import { WhatsappGroupsPanel } from '@duncit/whatsapp-groups';

/**
 * CRM › Tools › WhatsApp Groups: the groups the linked numbers are in, and
 * everything that can be done to one. The same panel as Communications ›
 * WhatsApp › Groups (@duncit/whatsapp-groups); the CRM app has its twin.
 */
export default function WhatsAppGroupsPage() {
  const { t } = useTranslation();
  return (
    <Box sx={{ p: { xs: 2, md: 3 } }}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mb: 2 }}>
        <GroupsIcon color="success" />
        <Typography component="h1" variant="h5" sx={{ fontWeight: 800 }}>
          {t('shell.nav.whatsappGroups')}
        </Typography>
      </Stack>
      <WhatsappGroupsPanel />
    </Box>
  );
}
