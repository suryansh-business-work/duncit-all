import { Box, ButtonBase } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import type { ChatUser } from '@duncit/gql-types';
import { useTranslation } from '../../i18n/useTranslation';
import MessageText from './MessageText';

interface Props {
  message: {
    id: string;
    type: string;
    text: string;
    image_url?: string | null;
    mention_users?: ReadonlyArray<Pick<ChatUser, 'user_id' | 'full_name'>> | null;
  };
  mine: boolean;
  /** Opens a photo full screen, where it can be zoomed. */
  onOpenImage?: (id: string) => void;
  /** A highlighted @mention was activated. */
  onOpenProfile?: (userId: string) => void;
}

/** What a bubble carries: a photo, or its words. */
export default function BubbleContent({ message, mine, onOpenImage, onOpenProfile }: Readonly<Props>) {
  const { t } = useTranslation();
  if (message.type !== 'IMAGE') {
    return (
      <MessageText
        text={message.text}
        mine={mine}
        mentioned={message.mention_users ?? []}
        onOpenProfile={(userId) => onOpenProfile?.(userId)}
      />
    );
  }
  return (
    <ButtonBase
      aria-label={t('mweb.common.zoomImage')}
      data-testid={`chat-message-image-${message.id}`}
      onClick={() => onOpenImage?.(message.id)}
      // A tap on the photo opens it; it is not the bubble's double-tap to react.
      onDoubleClick={(e) => e.stopPropagation()}
      sx={{ borderRadius: `${radii.xs}px`, overflow: 'hidden', cursor: 'zoom-in', display: 'block' }}
    >
      <Box
        component="img"
        src={message.image_url ?? undefined}
        alt={t('mweb.chatRoom.image')}
        sx={{ maxWidth: 240, maxHeight: 240, borderRadius: `${radii.xs}px`, display: 'block' }}
      />
    </ButtonBase>
  );
}
