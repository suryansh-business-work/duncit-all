import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { Box, Stack, Tooltip, Typography } from '@mui/material';
import { DuncitIconButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { copyToClipboard } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import { SCREEN_READER_ONLY } from '../learning-comments/screenReaderOnly';
import AnswerText from './AnswerText';
import AskSources from './AskSources';
import { leansOnUnwatched, watchedVideoCount } from './askLogic';
import type { ChatLine, LearningAskSource } from './types';

interface Props {
  line: ChatLine;
  onOpenSource: (source: LearningAskSource) => void;
}

/** What an answer rests on, in a line: the videos the person has watched, and a plain note when it also leans on ones they have not. */
function Basis({ line }: Readonly<{ line: ChatLine }>) {
  const { t } = useTranslation();
  const watched = watchedVideoCount(line.sources);
  const unwatched = leansOnUnwatched(line);
  return (
    <>
      {watched > 0 && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('learning.ask.basedOn', { count: watched })}
        </Typography>
      )}
      {unwatched && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('learning.ask.notWatchedNote')}
        </Typography>
      )}
    </>
  );
}

/** One line of the chat: the person's question on the right, an answer on the left with its sources and a copy button. */
export default function AskMessage({ line, onOpenSource }: Readonly<Props>) {
  const { t } = useTranslation();
  const mine = line.role === 'user';

  const copy = async () => {
    if (await copyToClipboard(line.content)) notifySuccess(t('learning.ask.copied'));
    else notifyError(t('learning.ask.copyFailed'));
  };

  return (
    <Box component="article" data-testid={mine ? 'learning-ask-question' : 'learning-ask-reply'} sx={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '92%' }}>
      <Box component="span" sx={SCREEN_READER_ONLY}>
        {mine ? t('learning.ask.youAsked') : t('learning.ask.answerIs')}
      </Box>
      <Stack
        spacing={1}
        sx={{
          px: 1.5,
          py: 1,
          borderRadius: 2,
          border: 1,
          borderColor: mine ? 'primary.main' : 'divider',
          bgcolor: mine ? 'primary.main' : 'background.paper',
          color: mine ? 'primary.contrastText' : 'text.primary',
        }}
      >
        {mine ? (
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {line.content}
          </Typography>
        ) : (
          <>
            <AnswerText text={line.content} />
            {line.sources.length > 0 && <AskSources sources={line.sources} onOpen={onOpenSource} />}
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Stack sx={{ minWidth: 0 }}>
                <Basis line={line} />
              </Stack>
              <Tooltip title={t('learning.ask.copy')}>
                <DuncitIconButton size="small" aria-label={t('learning.ask.copy')} onClick={copy}>
                  <ContentCopyIcon fontSize="small" />
                </DuncitIconButton>
              </Tooltip>
            </Stack>
          </>
        )}
      </Stack>
    </Box>
  );
}
