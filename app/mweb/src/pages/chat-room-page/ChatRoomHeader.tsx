import type { ReactNode } from 'react';
import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { DuncitRoundButton } from '@duncit/buttons';
import { chatRoomInitials } from '@duncit/utils';
import { HEADER_BUTTON_SX } from '../support-chat/calmStyles';
import { useTranslation } from '../../i18n/useTranslation';

interface ChatRoomHeaderProps {
  title?: string;
  /** A club's room, not a pod's. */
  isClub: boolean;
  onBack: () => void;
  /** Opens the linked pod's detail page (group name is tappable). */
  onOpenPod: () => void;
  /** Buttons at the right end — the mute bell. */
  actions?: ReactNode;
}

export default function ChatRoomHeader({
  title,
  isClub,
  onBack,
  onOpenPod,
  actions,
}: Readonly<ChatRoomHeaderProps>) {
  const { t } = useTranslation();
  const label = title || 'Chat';
  const hint = t(isClub ? 'mweb.chatRoom.clubHint' : 'mweb.chatRoom.podHint');

  return (
    <Stack
      direction="row"
      spacing={1.5}
      sx={{
        alignItems: "center",
        px: { xs: 1.25, sm: 2 },
        py: 1,
        bgcolor: 'background.default',
      }}>
      <DuncitRoundButton data-testid="chat-room-back" aria-label={t('mweb.common.goBack')} onClick={onBack} sx={HEADER_BUTTON_SX}>
        <ArrowBackRoundedIcon />
      </DuncitRoundButton>
      {/* The page's h1 wraps the button: a heading nested INSIDE a button
          is flattened away by assistive tech (1.3.1). */}
      <Box component="h1" sx={{ m: 0, flex: 1, minWidth: 0, display: 'flex', font: 'inherit' }}>
        <ButtonBase
          data-testid="chat-room-open-pod"
          onClick={onOpenPod}
          aria-label={`${label}, ${hint}`}
          sx={{ flex: 1, minWidth: 0, borderRadius: '14px', py: 0.5, gap: 1.25, justifyContent: 'flex-start' }}
        >
          <Box
            aria-hidden
            sx={{
              width: 40,
              height: 40,
              flexShrink: 0,
              borderRadius: '14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              bgcolor: 'primary.main',
              color: 'primary.contrastText',
              fontSize: 15,
              fontWeight: 700,
            }}
          >
            {chatRoomInitials(label)}
          </Box>
          <Box sx={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
            <Typography component="span" sx={{ display: 'block', fontSize: '1rem', fontWeight: 700, lineHeight: 1.2 }} noWrap>
              {label}
            </Typography>
            <Typography variant="caption" noWrap sx={{ display: 'block', color: 'text.secondary' }}>
              {hint}
            </Typography>
          </Box>
        </ButtonBase>
      </Box>
      {actions}
    </Stack>
  );
}