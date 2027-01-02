import { ButtonBase, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { useTranslation } from '../../i18n/useTranslation';
import ChatBubbleOutlineIcon from '@mui/icons-material/ChatBubbleOutlined';
import type { HomeStatusViewerSlide } from './HomeStatusViewer';
import { mediaScrimSx } from '../../theme/mediaScrim';

interface Props {
  current?: HomeStatusViewerSlide;
  timeLabel: string | null;
  nextPeek: HomeStatusViewerSlide[];
  index: number;
  onJumpTo: (idx: number) => void;
  hasOpenButton: boolean;
  /** The pinned Duncit group names its caption; a story's carries no test id. */
  captionTestId?: string;
}

export default function HomeStatusViewerDetails({
  current,
  timeLabel,
  nextPeek,
  index,
  onJumpTo,
  hasOpenButton,
  captionTestId,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack
      data-testid="home-status-viewer-details"
      spacing={1}
      sx={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        px: 1.5,
        pb: hasOpenButton
          ? 'calc(72px + env(safe-area-inset-bottom))'
          : 'calc(18px + env(safe-area-inset-bottom))',
        zIndex: 3,
        ...mediaScrimSx('bottom'),
      }}
    >
      {current?.caption && (
        <Typography
          data-testid={captionTestId}
          variant="body2"
          sx={{ color: '#fff' }}
        >
          {current.caption}
        </Typography>
      )}
      {timeLabel && !current?.caption && (
        <Typography variant="caption" sx={{ color: '#fff' }}>
          {timeLabel}
        </Typography>
      )}
      {current?.commentCount != null && (
        <Stack
          direction="row"
          spacing={0.5}
          sx={{
            alignItems: "center",
            color: '#fff'
          }}>
          <ChatBubbleOutlineIcon fontSize="small" />
          <Typography variant="caption">{current.commentCount}</Typography>
        </Stack>
      )}
      {nextPeek.length > 0 && (
        <Stack direction="row" spacing={1} sx={{ overflow: 'hidden' }}>
          {nextPeek.map((s, i) => {
            const peekKey = s.id ?? s.mediaUrl ?? s.thumbnailUrl;
            return (
              <ButtonBase
                key={peekKey}
                data-testid={`home-status-viewer-peek-${peekKey}`}
                aria-label={t('mweb.a11y.goToStory', { vars: { number: index + 2 + i } })}
                onClick={() => onJumpTo(index + 1 + i)}
                sx={{
                  width: 56,
                  height: 56,
                  borderRadius: `${radii.xs}px`,
                  bgcolor: 'rgba(255,255,255,0.18)',
                  border: '1px solid rgba(255,255,255,0.32)',
                  backgroundImage:
                    s.thumbnailUrl || s.mediaUrl ? `url(${s.thumbnailUrl || s.mediaUrl})` : undefined,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  flexShrink: 0,
                }}
              />
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}
