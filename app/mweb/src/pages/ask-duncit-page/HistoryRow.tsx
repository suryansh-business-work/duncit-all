import { Box, ButtonBase, Stack, Typography } from '@mui/material';
import ChatIcon from '@mui/icons-material/ChatBubbleOutlineRounded';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { CARD_BADGE_SX } from './SuggestionCards';

interface Props {
  /** Draws the chat mark, and keeps a long title to one line. */
  chat?: boolean;
  title: string;
  detail?: string;
  current?: boolean;
  removeLabel: string;
  onOpen?: () => void;
  onRemove: () => void;
}

/** One chat, or one remembered fact, as a card with its delete button. Native twin: AskHistoryRow. */
export default function HistoryRow({ chat = false, title, detail, current = false, removeLabel, onOpen, onRemove }: Readonly<Props>) {
  const words = (
    <>
      {chat && (
        <Box aria-hidden="true" component="span" sx={CARD_BADGE_SX}>
          <ChatIcon fontSize="small" />
        </Box>
      )}
      <Stack component="span" sx={{ flex: 1, minWidth: 0 }}>
        <Typography component="span" variant="subtitle2" noWrap={chat} sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {detail && (
          <Typography component="span" variant="caption" noWrap sx={{ color: 'text.secondary' }}>
            {detail}
          </Typography>
        )}
      </Stack>
    </>
  );
  const wordsSx = { flex: 1, minWidth: 0, gap: 1.5, p: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'flex-start', textAlign: 'left' } as const;
  return (
    <Stack component="li" direction="row" sx={{ alignItems: 'center', pr: 1, borderRadius: '20px', bgcolor: 'background.paper', border: 1, borderColor: current ? 'primary.main' : 'transparent' }}>
      {onOpen ? (
        <ButtonBase onClick={onOpen} aria-current={current ? 'true' : undefined} sx={{ ...wordsSx, borderRadius: '20px' }}>
          {words}
        </ButtonBase>
      ) : (
        <Box sx={wordsSx}>{words}</Box>
      )}
      <DuncitIconButton aria-label={removeLabel} onClick={onRemove}>
        <DeleteOutlineIcon fontSize="small" />
      </DuncitIconButton>
    </Stack>
  );
}
