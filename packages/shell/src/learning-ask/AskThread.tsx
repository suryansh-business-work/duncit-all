import { useEffect, useRef } from 'react';
import { Alert, Box, CircularProgress, LinearProgress, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '../i18n/useTranslation';
import AskEmpty from './AskEmpty';
import AskFailureAlert from './AskFailureAlert';
import AskMessage from './AskMessage';
import AskSuggestions from './AskSuggestions';
import { lastFollowUps, userLine } from './askLogic';
import type { FailedAsk, ThreadLoad } from './useLearningAsk';
import type { ChatLine, LearningAskSource } from './types';

interface Props {
  lines: readonly ChatLine[];
  load: ThreadLoad;
  /** The question being answered now. */
  pending: string | null;
  failed: FailedAsk | null;
  onAsk: (question: string) => void;
  onReload: () => void;
  onOpenSource: (source: LearningAskSource) => void;
}

/**
 * The conversation: it scrolls on its own, so the header and the box to write
 * in stay where they are, and it follows the newest line. A screen reader hears
 * each line as it is added.
 */
export default function AskThread({ lines, load, pending, failed, onAsk, onReload, onOpenSource }: Readonly<Props>) {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement>(null);
  const followUps = pending === null && !failed ? lastFollowUps(lines) : [];

  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [lines.length, pending, failed]);

  return (
    <Box
      ref={scroller}
      role="region"
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a scrolling log has to be reachable by keyboard (WCAG 2.1.1)
      tabIndex={0}
      sx={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', px: 2, py: 1.5 }} aria-label={t('learning.ask.logLabel')}>
      <Stack role="log" aria-live="polite" spacing={1.5}>
        {load === 'loading' && <LinearProgress role="status" aria-label={t('learning.ask.loading')} />}
        {load === 'error' && (
          <Alert severity="error" action={<DuncitButton size="small" color="inherit" onClick={onReload}>{t('learning.ask.retry')}</DuncitButton>}>
            {t('learning.ask.loadFailed')}
          </Alert>
        )}
        {load === 'ready' && lines.length === 0 && pending === null && !failed && <AskEmpty onPick={onAsk} />}
        {lines.map((line) => (
          <AskMessage key={line.id} line={line} onOpenSource={onOpenSource} />
        ))}
        {pending !== null && (
          <>
            <AskMessage line={userLine('pending', pending)} onOpenSource={onOpenSource} />
            <Stack direction="row" spacing={1} role="status" sx={{ alignItems: 'center', color: 'text.secondary' }}>
              <CircularProgress size={16} aria-hidden />
              <Typography variant="body2">{t('learning.ask.thinking')}</Typography>
            </Stack>
          </>
        )}
        {failed && (
          <>
            <AskMessage line={userLine('failed', failed.question)} onOpenSource={onOpenSource} />
            <AskFailureAlert failure={failed.failure} onRetry={() => onAsk(failed.question)} />
          </>
        )}
        {followUps.length > 0 && <AskSuggestions label={t('learning.ask.followUpsLabel')} suggestions={followUps} disabled={false} onPick={onAsk} />}
      </Stack>
    </Box>
  );
}
