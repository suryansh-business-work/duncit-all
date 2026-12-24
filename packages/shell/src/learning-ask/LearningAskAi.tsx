import { useId } from 'react';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DeleteSweepOutlinedIcon from '@mui/icons-material/DeleteSweepOutlined';
import { Box, Divider, Stack, Tooltip, Typography } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { DuncitErrorBoundary } from '@duncit/ui';
import { useTranslation } from '../i18n/useTranslation';
import { LEARNING_LOGGER } from '../learning-player/learning';
import { AskForm } from './ask-form';
import AskThread from './AskThread';
import type { LearningAskAiProps } from './types';
import { useLearningAsk } from './useLearningAsk';

function AskPanel({ portal, tutorialId, language, onOpenSource, variant = 'panel' }: Readonly<LearningAskAiProps>) {
  const { t } = useTranslation();
  const headingId = useId();
  const chat = useLearningAsk({ portal, tutorialId, language });
  const drawer = variant === 'drawer';

  return (
    <Box
      component="section"
      aria-labelledby={headingId}
      data-testid="learning-ask"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        height: drawer ? '100%' : (theme) => `min(${theme.spacing(80)}, 80dvh)`,
        minHeight: 0,
        border: drawer ? 0 : 1,
        borderColor: 'divider',
        borderRadius: drawer ? 0 : 2,
        bgcolor: 'background.default',
        overflow: 'hidden',
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 2, py: 1.25 }}>
        <AutoAwesomeIcon color="primary" aria-hidden />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography id={headingId} variant="subtitle1" component="h2">
            {t('learning.ask.title')}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t('learning.ask.subtitle')}
          </Typography>
        </Box>
        {chat.canClear && (
          <Tooltip title={t('learning.ask.clear')}>
            <DuncitIconButton aria-label={t('learning.ask.clear')} onClick={chat.clear}>
              <DeleteSweepOutlinedIcon />
            </DuncitIconButton>
          </Tooltip>
        )}
      </Stack>
      <Divider />
      <AskThread
        lines={chat.lines}
        load={chat.load}
        pending={chat.pending}
        failed={chat.failed}
        onAsk={chat.ask}
        onReload={chat.reload}
        onOpenSource={onOpenSource}
      />
      <Divider />
      <Box sx={{ px: 2, pt: 1.5, pb: (theme) => `max(env(safe-area-inset-bottom), ${theme.spacing(1)})` }}>
        <AskForm
          onSubmit={chat.ask}
          busy={chat.pending !== null}
          // eslint-disable-next-line jsx-a11y/no-autofocus -- only inside the box the person just opened (WCAG 2.4.3)
          autoFocus={drawer}
        />
      </Box>
    </Box>
  );
}

/**
 * Ask AI, based on what a person has learned: a chat panel over the Learning
 * videos they may watch, the ones they have watched first. Answers cite the
 * moment of the video they came from (`onOpenSource` opens it), say plainly
 * when the videos do not cover a question, and are kept as one chat per portal
 * or video until the person clears it. A crash inside it stays inside it.
 */
export default function LearningAskAi(props: Readonly<LearningAskAiProps>) {
  return (
    <DuncitErrorBoundary logger={LEARNING_LOGGER} surface="portal" resetKey={`${props.portal ?? ''}|${props.tutorialId ?? ''}`}>
      <AskPanel {...props} />
    </DuncitErrorBoundary>
  );
}
