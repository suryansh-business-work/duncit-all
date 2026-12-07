import { Avatar, Stack } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';

interface Props {
  images: readonly string[];
  onRemove: (url: string) => void;
}

/** The pictures waiting to go with the next request, each with its own remove button. */
export default function ReelChatAttachments({ images, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  if (images.length === 0) return null;
  return (
    <Stack direction="row" role="group" aria-label={t('ai.reels.chat.attachments')} sx={{ flexWrap: 'wrap', gap: 0.75 }}>
      {images.map((url, index) => (
        <Stack
          key={url}
          direction="row"
          sx={{ alignItems: 'center', border: '1px solid', borderColor: 'divider', borderRadius: 2, pl: 0.5 }}
          data-testid={`reel-chat-attachment-${index + 1}`}
        >
          <Avatar variant="rounded" src={url} alt="" sx={{ width: 32, height: 32 }} />
          <DuncitIconButton size="small" aria-label={t('ai.reels.chat.removeAttachment', { vars: { number: index + 1 } })} onClick={() => onRemove(url)}>
            <CloseIcon fontSize="small" />
          </DuncitIconButton>
        </Stack>
      ))}
    </Stack>
  );
}
