import { useState } from 'react';
import { Box, Popover, Tooltip } from '@mui/material';
import EmojiEmotionsIcon from '@mui/icons-material/EmojiEmotions';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { EMOJI } from './emoji';

/** A grid of emoji; pressing one adds it to the message and leaves the grid open for another. */
export default function EmojiPicker({ onPick }: Readonly<{ onPick: (emoji: string) => void }>) {
  const { t } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <>
      <Tooltip title={t('marketing.chats.emoji')}>
        <DuncitIconButton aria-label={t('marketing.chats.emoji')} aria-haspopup="dialog" onClick={(event) => setAnchor(event.currentTarget)} data-testid="chat-emoji">
          <EmojiEmotionsIcon />
        </DuncitIconButton>
      </Tooltip>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
        transformOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{ paper: { 'aria-label': t('marketing.chats.emoji') } }}
      >
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', p: 1, maxWidth: '100%' }} data-testid="chat-emoji-grid">
          {EMOJI.map((emoji) => (
            <DuncitIconButton key={emoji} aria-label={emoji} onClick={() => onPick(emoji)}>
              {emoji}
            </DuncitIconButton>
          ))}
        </Box>
      </Popover>
    </>
  );
}
