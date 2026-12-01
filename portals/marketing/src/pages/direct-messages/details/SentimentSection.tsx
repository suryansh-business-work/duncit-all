import { Box, Chip, LinearProgress, Stack, Tooltip, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import SentimentSatisfiedAltIcon from '@mui/icons-material/SentimentSatisfiedAlt';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingFlatIcon from '@mui/icons-material/TrendingFlat';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import { DuncitButton } from '@duncit/buttons';
import { useDateFormat, useTranslation } from '@duncit/app-settings';
import type { SocialChatSentiment } from '../../inbox-page/dm.queries';
import { EMOTION_LABEL, MOOD_COLOR, MOOD_LABEL, TREND_LABEL, URGENCY_COLOR, URGENCY_LABEL } from '../copy';
import DetailsSection from './DetailsSection';

const TREND_ICON = { UP: <TrendingUpIcon />, STEADY: <TrendingFlatIcon />, DOWN: <TrendingDownIcon /> } as const;

/** Each read of the feeling as a bar, oldest first, so a chat shows how it moved. Said in words for a screen reader. */
function History({ points }: Readonly<{ points: SocialChatSentiment['history'] }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  if (points.length < 2) return null;
  return (
    <Stack spacing={0.5}>
      <Typography variant="caption" color="text.secondary">
        {t('marketing.chats.sentimentHistory')}
      </Typography>
      <Stack component="ol" direction="row" spacing={0.5} sx={{ m: 0, p: 0, listStyle: 'none', height: 40, alignItems: 'flex-end' }} data-testid="chat-sentiment-history">
        {points.map((point, at) => {
          const label = t('marketing.chats.sentimentPoint', { vars: { score: point.score, at: point.at ? formatDateTime(point.at) : '' } });
          return (
            <Tooltip key={point.at ?? at} title={label}>
              <Box component="li" aria-label={label} sx={{ flex: 1, minWidth: 4, height: `${Math.max(point.score, 4)}%`, bgcolor: 'primary.main', borderRadius: 0.5 }} />
            </Tooltip>
          );
        })}
      </Stack>
    </Stack>
  );
}

function Reading({ sentiment }: Readonly<{ sentiment: SocialChatSentiment }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { score, mood, trend, urgency, emotions, reason, advice, read_at: at } = sentiment;
  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <Chip size="small" color={MOOD_COLOR[mood]} label={t('marketing.chats.sentimentScore', { vars: { mood: t(MOOD_LABEL[mood]), score } })} data-testid="chat-sentiment-score" />
        <Chip size="small" variant="outlined" icon={TREND_ICON[trend]} label={t(TREND_LABEL[trend])} />
        <Chip size="small" variant="outlined" color={URGENCY_COLOR[urgency]} label={t(URGENCY_LABEL[urgency])} />
        {emotions.map((emotion) => (
          <Chip key={emotion} size="small" variant="outlined" label={t(EMOTION_LABEL[emotion])} />
        ))}
      </Stack>
      <LinearProgress variant="determinate" value={score} color={MOOD_COLOR[mood]} aria-label={t('marketing.chats.sentiment')} />
      <Typography variant="body2">{reason}</Typography>
      {advice.length > 0 && (
        <Stack>
          <Typography variant="subtitle2" component="h4">
            {t('marketing.chats.sentimentAdvice')}
          </Typography>
          <Stack component="ul" sx={{ m: 0, pl: 3 }}>
            {[...new Set(advice)].map((line) => (
              <Typography key={line} component="li" variant="body2">
                {line}
              </Typography>
            ))}
          </Stack>
        </Stack>
      )}
      <History points={sentiment.history} />
      {at && (
        <Typography variant="caption" color="text.secondary">
          {t('marketing.chats.scoredAt', { vars: { at: formatDateTime(at) } })}
        </Typography>
      )}
    </Stack>
  );
}

interface Props {
  sentiment: SocialChatSentiment | null;
  analysing: boolean;
  onAnalyse: () => Promise<boolean>;
}

/** How the person feels, as the AI reads it: a score, the mood and where it is going, why, what to do, and a way to have it read now. */
export default function SentimentSection({ sentiment, analysing, onAnalyse }: Readonly<Props>) {
  const { t } = useTranslation();
  const summary = sentiment ? t('marketing.chats.sentimentScore', { vars: { mood: t(MOOD_LABEL[sentiment.mood]), score: sentiment.score } }) : t('marketing.chats.sentimentNone');
  return (
    <DetailsSection name="sentiment" title={t('marketing.chats.sentiment')} summary={summary} icon={<SentimentSatisfiedAltIcon fontSize="small" />}>
      <Stack spacing={1.5}>
        {sentiment ? (
          <Reading sentiment={sentiment} />
        ) : (
          <Typography variant="body2" color="text.secondary">
            {t('marketing.chats.sentimentNotRead')}
          </Typography>
        )}
        <DuncitButton size="small" startIcon={<AutoAwesomeIcon />} onClick={onAnalyse} loading={analysing} data-testid="chat-sentiment-analyse">
          {sentiment ? t('marketing.chats.sentimentAgain') : t('marketing.chats.sentimentAnalyse')}
        </DuncitButton>
      </Stack>
    </DetailsSection>
  );
}
