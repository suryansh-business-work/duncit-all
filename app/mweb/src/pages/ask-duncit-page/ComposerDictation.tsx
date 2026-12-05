import { DictationBar } from '@duncit/ui';
import { DICTATION_KEYS, endAskDuncitDictation, type DictationControls } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  dictation: DictationControls;
  /** What is typed already: what was said goes after it. */
  typed: string;
  setText: (text: string) => void;
  send: (text: string) => void;
  onError: (message: string) => void;
}

/** The message box while somebody speaks: cancel, the live wave, put it in the box, or send it. Native twin: AskDictationBar. */
export default function ComposerDictation({ dictation, typed, setText, send, onError }: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = { cancel: t(DICTATION_KEYS.cancel), done: t(DICTATION_KEYS.done), send: t(DICTATION_KEYS.send), listening: t(DICTATION_KEYS.listening), reading: t(DICTATION_KEYS.reading) };
  const end = async (how: Parameters<typeof endAskDuncitDictation>[0]) => {
    const failed = await endAskDuncitDictation(how, dictation, { typed, setText, send });
    if (failed) onError(t(failed));
  };
  return (
    <DictationBar
      levels={dictation.levels}
      reading={dictation.phase === 'READING'}
      heard={dictation.heard}
      labels={labels}
      onEnd={(how) => {
        end(how).catch(() => undefined);
      }}
    />
  );
}
