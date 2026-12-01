import { LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { MARK_LABEL } from '../copy';
import type { VideoScore } from '../queries';

/** The prompt score and where it came from. A plan whose review could not be read has none. */
export default function ScoreCard({ score }: Readonly<{ score: VideoScore | null }>) {
  const { t } = useTranslation();
  return (
    <SectionCard
      title={t('marketing.videoGen.think.score')}
      action={
        score && (
          <Typography variant="h5" component="p" data-testid="video-score">
            {score.total}
          </Typography>
        )
      }
    >
      {!score && <Typography variant="body2">{t('marketing.videoGen.think.noScore')}</Typography>}
      <Stack spacing={1.5}>
        {score?.parts.map((part) => {
          const label = t(MARK_LABEL[part.key] ?? part.key);
          return (
            <Stack key={part.key} spacing={0.25}>
              <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                <Typography variant="body2">{label}</Typography>
                <Typography variant="body2">{part.score}</Typography>
              </Stack>
              <LinearProgress variant="determinate" value={part.score} aria-label={label} />
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {part.reason}
              </Typography>
            </Stack>
          );
        })}
      </Stack>
    </SectionCard>
  );
}
