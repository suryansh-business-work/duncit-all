import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import PlayCircleOutlinedIcon from '@mui/icons-material/PlayCircleOutlined';
import { Chip, Stack, Tooltip } from '@mui/material';
import { formatTutorialDuration } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import type { LearningAiSource, LearningAskSource } from './types';

interface Props {
  sources: readonly LearningAiSource[];
  onOpen: (source: LearningAskSource) => void;
}

/** Where in the videos an answer came from: each chip opens that video at that moment. The words said there show on hover and focus. */
export default function AskSources({ sources, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack role="group" aria-label={t('learning.ask.sourcesLabel')} direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: 'wrap' }}>
      {sources.map((source, index) => {
        const time = formatTutorialDuration(source.start_sec);
        const vars = { title: source.title, time };
        const label = source.watched ? t('learning.ask.openSourceWatched', { vars }) : t('learning.ask.openSource', { vars });
        return (
          <Tooltip key={`${source.tutorial_id}-${source.start_sec}-${index}`} title={source.snippet} describeChild>
            <Chip
              size="small"
              variant="outlined"
              icon={source.watched ? <CheckCircleOutlinedIcon /> : <PlayCircleOutlinedIcon />}
              label={`${source.title} · ${time}`}
              aria-label={label}
              onClick={() => onOpen({ tutorial_id: source.tutorial_id, start_sec: source.start_sec })}
              sx={{ maxWidth: '100%' }}
            />
          </Tooltip>
        );
      })}
    </Stack>
  );
}
