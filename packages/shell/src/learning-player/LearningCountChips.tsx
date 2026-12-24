import { Stack, Typography } from '@mui/material';
import ChatBubbleOutlinedIcon from '@mui/icons-material/ChatBubbleOutlined';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { useTranslation } from '../i18n/useTranslation';

/** What a video has gathered: views, likes and comments. */
export interface LearningCounts {
  views: number;
  likes: number;
  comments: number;
}

/** 1200 as "1.2K": the short form for a count in a row of chips. */
export const compactCount = (count: number, locale: string): string =>
  new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(Number.isFinite(count) && count > 0 ? count : 0);

/** The views, likes and comments of a video as three small counts with icons; each reads out in full for a screen reader. */
export default function LearningCountChips({ counts }: Readonly<{ counts: LearningCounts }>) {
  const { t, locale } = useTranslation();
  const items = [
    { key: 'views', icon: <VisibilityOutlinedIcon fontSize="small" />, count: counts.views },
    { key: 'likes', icon: <ThumbUpOutlinedIcon fontSize="small" />, count: counts.likes },
    { key: 'comments', icon: <ChatBubbleOutlinedIcon fontSize="small" />, count: counts.comments },
  ] as const;
  return (
    <Stack direction="row" spacing={2} useFlexGap role="list" data-testid="learning-count-chips" sx={{ flexWrap: 'wrap', color: 'text.secondary' }}>
      {items.map((item) => (
        <Stack key={item.key} direction="row" spacing={0.5} role="listitem" aria-label={t(`learning.player.counts.${item.key}`, { count: item.count })} sx={{ alignItems: 'center' }}>
          {item.icon}
          <Typography variant="body2" aria-hidden>
            {compactCount(item.count, locale)}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}
