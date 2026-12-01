import { useEffect, useState } from 'react';
import { Stack, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyOutlinedIcon from '@mui/icons-material/ContentCopyOutlined';
import ThumbUpAltOutlinedIcon from '@mui/icons-material/ThumbUpAltOutlined';
import ThumbDownAltOutlinedIcon from '@mui/icons-material/ThumbDownAltOutlined';
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined';
import StopCircleOutlinedIcon from '@mui/icons-material/StopCircleOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { markdownToPlainText } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import type { Message } from './queries';

interface Props {
  message: Message;
  voice: boolean;
  speaking: boolean;
  onRate: (messageId: string, rating: 'UP' | 'DOWN') => void;
  onSpeak: (messageId: string, text: string) => void;
}

/** How long "copied" stays on the button. */
const COPIED_MS = 2000;

/** Under a finished answer: copy it, rate it, hear it. Native twin: AskAnswerActions. */
export default function AnswerActions({ message, voice, speaking, onRate, onSpeak }: Readonly<Props>) {
  const { t } = useTranslation();
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const rated = message.feedback_rating;

  useEffect(() => {
    if (copy === 'idle') return undefined;
    const timer = globalThis.setTimeout(() => setCopy('idle'), COPIED_MS);
    return () => globalThis.clearTimeout(timer);
  }, [copy]);

  const copyAnswer = async () => {
    try {
      await navigator.clipboard.writeText(markdownToPlainText(message.content));
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  };

  return (
    <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
      <DuncitIconButton data-testid="ask-duncit-copy" size="small" aria-label={t(copy === 'copied' ? 'askDuncit.copied' : 'askDuncit.copy')} onClick={() => { copyAnswer().catch(() => undefined); }}>
        {copy === 'copied' ? <CheckIcon fontSize="small" /> : <ContentCopyOutlinedIcon fontSize="small" />}
      </DuncitIconButton>
      <DuncitIconButton size="small" aria-label={t('askDuncit.feedback.up')} aria-pressed={rated === 'UP'} color={rated === 'UP' ? 'primary' : 'default'} onClick={() => onRate(message.id, 'UP')}>
        <ThumbUpAltOutlinedIcon fontSize="small" />
      </DuncitIconButton>
      <DuncitIconButton size="small" aria-label={t('askDuncit.feedback.down')} aria-pressed={rated === 'DOWN'} color={rated === 'DOWN' ? 'primary' : 'default'} onClick={() => onRate(message.id, 'DOWN')}>
        <ThumbDownAltOutlinedIcon fontSize="small" />
      </DuncitIconButton>
      {voice && (
        <DuncitIconButton size="small" aria-label={t(speaking ? 'askDuncit.voice.stopReading' : 'askDuncit.voice.readAloud')} onClick={() => onSpeak(message.id, message.content)}>
          {speaking ? <StopCircleOutlinedIcon fontSize="small" /> : <VolumeUpOutlinedIcon fontSize="small" />}
        </DuncitIconButton>
      )}
      {copy === 'failed' && (
        <Typography variant="caption" role="alert" sx={{ color: 'error.main' }}>
          {t('askDuncit.copyFailed')}
        </Typography>
      )}
      {message.low_confidence && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('askDuncit.lowConfidence')}
        </Typography>
      )}
    </Stack>
  );
}
