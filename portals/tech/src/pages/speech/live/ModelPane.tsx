import { Alert, Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { logs } from '@duncit/logs';
import type { Translate } from '../shared';
import type { Recording } from './live.audio';
import { useModelTest, type TestState, type TestView } from './useModelTest';

interface Props {
  model: string;
  language: string;
  recording: Recording;
}

function stateLabel(state: TestState, t: Translate): string {
  const labels: Record<TestState, string> = {
    LISTENING: t('speech.live.stateListening'),
    CATCHING_UP: t('speech.live.stateCatchingUp'),
    WAITING: t('speech.live.stateWaiting'),
    DONE: t('speech.live.stateDone'),
    FAILED: t('speech.live.stateFailed'),
  };
  return labels[state];
}

const STATE_COLOR = { LISTENING: 'primary', CATCHING_UP: 'info', WAITING: 'warning', DONE: 'success', FAILED: 'error' } as const;

const oneDecimal = (ms: number): number => Math.round(ms / 100) / 10;
const wordCount = (text: string): number => text.split(' ').filter(Boolean).length;

/** The measurements there are so far, as short texts. */
function factsOf(view: TestView, text: string, t: Translate): string[] {
  const { final, language, factor, delayMs, loadMs, behindMs } = view;
  if (factor === null) return [];
  const facts = [
    t('speech.live.speed', { vars: { factor: Math.round(factor * 100) / 100 } }),
    t('speech.live.delay', { vars: { seconds: oneDecimal(delayMs) } }),
    t('speech.live.words', { vars: { count: wordCount(text) } }),
  ];
  if (language) facts.push(t('speech.live.detected', { vars: { language } }));
  if (final.length > 0) {
    const sum = final.reduce((total, line) => total + line.confidence, 0);
    facts.push(t('speech.live.confidence', { vars: { value: Math.round((sum * 100) / final.length) } }));
  }
  if (loadMs >= 100) facts.push(t('speech.live.loadTime', { vars: { seconds: oneDecimal(loadMs) } }));
  if (behindMs >= 1000) facts.push(t('speech.live.behind', { vars: { seconds: oneDecimal(behindMs) } }));
  return facts;
}

/** What one model hears, as it hears it. */
export default function ModelPane({ model, language, recording }: Readonly<Props>) {
  const { t } = useTranslation();
  const { view, retry } = useModelTest(model, language, recording);
  const text = view.final.map((line) => line.text).join(' ');
  const pending = view.pending.map((line) => line.text).join(' ');

  const copy = async () => {
    try {
      await globalThis.navigator.clipboard.writeText(text);
      notifySuccess(t('speech.live.copied'));
    } catch (error) {
      logs.portal.tech.warn('SpeechLive', 'copy', { error });
      notifyError(t('speech.live.copyFailed'));
    }
  };
  const tryAgain = (
    <DuncitButton size="small" variant="text" color="inherit" onClick={retry}>
      {t('speech.live.retry')}
    </DuncitButton>
  );

  return (
    <Card variant="outlined" data-testid={`live-${model}`} sx={{ height: '100%' }}>
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6" component="h2">
              {model}
            </Typography>
            <Chip size="small" color={STATE_COLOR[view.state]} label={stateLabel(view.state, t)} />
          </Stack>
          <Box sx={{ minHeight: 96, maxHeight: 320, overflowY: 'auto' }}>
            <Typography component="div" role="log" aria-label={model} dir="auto">
              {text}
            </Typography>
            {pending ? (
              <Typography component="div" dir="auto" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
                {pending}
              </Typography>
            ) : null}
            {text || pending ? null : <Typography sx={{ color: 'text.secondary' }}>{t('speech.live.nothing')}</Typography>}
          </Box>
          {view.error ? (
            <Alert severity="error" action={tryAgain}>
              {view.error}
            </Alert>
          ) : null}
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            {factsOf(view, text, t).map((fact) => (
              <Chip key={fact} size="small" variant="outlined" label={fact} />
            ))}
          </Stack>
          {text ? (
            <Stack direction="row">
              <DuncitButton size="small" variant="text" onClick={copy}>
                {t('speech.live.copy')}
              </DuncitButton>
            </Stack>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
