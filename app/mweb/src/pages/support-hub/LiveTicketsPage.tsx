import { useNavigate } from 'react-router';
import { Box, CardActionArea, Paper, Stack, Typography } from '@mui/material';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { SUPPORT_FLAGS } from '@duncit/utils';
import SupportShell from './SupportShell';
import SupportFeatureOff from './SupportFeatureOff';
import { useFeatureFlag } from '../../hooks/useFeatureFlag';
import { useTranslation } from '../../i18n/useTranslation';
import { SURFACE_SX } from '../../theme';

/**
 * "Chat with Us" — a single entry point into the real-time agent chat. The
 * ticket inbox and the "New ticket" shortcut used to live here too, but this
 * page now offers only "Chat live with an agent" (tickets have their own
 * sections in the Support hub).
 */
export default function LiveTicketsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const liveChatOn = useFeatureFlag(SUPPORT_FLAGS.LIVE_CHAT, true);

  if (!liveChatOn) {
    return (
      <SupportShell title={t('mweb.common.chatWithUs')} backTo="/support">
        <SupportFeatureOff />
      </SupportShell>
    );
  }

  return (
    <SupportShell title={t('mweb.common.chatWithUs')} backTo="/support">
      <Paper sx={{ ...SURFACE_SX, overflow: 'hidden' }}>
        <CardActionArea
          data-testid="live-tickets-chat-entry"
          onClick={() => navigate('/live-chat')}
          sx={{ p: 2 }}
        >
          <Stack direction="row" spacing={1.5} sx={{
            alignItems: "center"
          }}>
            <Box
              sx={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                color: 'primary.contrastText',
                bgcolor: 'primary.main',
                flexShrink: 0,
              }}
            >
              <ForumOutlinedIcon fontSize="small" />
            </Box>
            <Typography sx={{ minWidth: 0, flex: 1, fontSize: '0.9375rem', fontWeight: 600 }} noWrap>
              {t('mweb.chatWithUs.chatLiveWithAnAgent')}
            </Typography>
            <ChevronRightRoundedIcon sx={{ color: 'text.secondary' }} />
          </Stack>
        </CardActionArea>
      </Paper>
    </SupportShell>
  );
}
