import { Chip, LinearProgress, Stack } from '@mui/material';
import CancelIcon from '@mui/icons-material/Cancel';
import PlaceIcon from '@mui/icons-material/Place';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import { useTranslation } from '@duncit/app-settings';
import type { SocialChatAttachmentInput, SocialChatLocationInput } from '../queries';

interface Props {
  attachment: SocialChatAttachmentInput | null;
  location: SocialChatLocationInput | null;
  uploading: boolean;
  progress: number;
  onRemoveAttachment: () => void;
  onRemoveLocation: () => void;
}

/** What goes with the message: the file being uploaded, the file, the place — each removable until it is sent. */
export default function Pending({ attachment, location, uploading, progress, onRemoveAttachment, onRemoveLocation }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1}>
      {uploading && <LinearProgress variant="determinate" value={progress} aria-label={t('marketing.chats.uploading')} />}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
        {attachment && (
          <Chip
            icon={<AttachFileIcon />}
            label={attachment.name}
            onDelete={onRemoveAttachment}
            deleteIcon={<CancelIcon titleAccess={t('marketing.chats.removeFile')} />}
            data-testid="chat-pending-file"
          />
        )}
        {location && (
          <Chip
            icon={<PlaceIcon />}
            label={location.label || `${location.latitude}, ${location.longitude}`}
            onDelete={onRemoveLocation}
            deleteIcon={<CancelIcon titleAccess={t('marketing.chats.removeLocation')} />}
            data-testid="chat-pending-location"
          />
        )}
      </Stack>
    </Stack>
  );
}
