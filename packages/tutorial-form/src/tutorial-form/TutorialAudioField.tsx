import type { VideoRules } from '@duncit/media-picker';
import type { TutorialLanguage } from '@duncit/gql-types';
import { useTutorialTranslation as useTranslation } from '../i18n';
import TutorialVideoField from './TutorialVideoField';
import { otherLanguage, TUTORIAL_LANGUAGE_NAMES, type TutorialAudioVersionValue } from './tutorial.types';

interface Props {
  /** The language of the main video; this field is for the other one. */
  mainLanguage: TutorialLanguage;
  value: TutorialAudioVersionValue[];
  error?: string;
  videoRules?: VideoRules;
  onChange: (versions: TutorialAudioVersionValue[]) => void;
}

/** The same recording spoken in the other language, which the players offer while the video plays. */
export default function TutorialAudioField({ mainLanguage, value, error, videoRules, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const language = otherLanguage(mainLanguage);
  const vars = { language: t(TUTORIAL_LANGUAGE_NAMES[language]) };
  const version = value.find((item) => item.language === language) ?? { language, video_url: '', duration_sec: 0 };
  return (
    <TutorialVideoField
      value={version.video_url}
      words={{
        title: t('support.tutorials.audioVideo', { vars }),
        choose: t('support.tutorials.audioChoose', { vars }),
        replace: t('support.tutorials.audioReplace', { vars }),
        remove: t('support.tutorials.audioRemove', { vars }),
        hint: t('support.tutorials.audioHint', { vars }),
        onRemove: () => onChange([]),
      }}
      durationSec={version.duration_sec}
      error={error}
      onUploaded={(video_url) => onChange([{ language, video_url, duration_sec: 0 }])}
      onDuration={(duration_sec) => onChange([{ ...version, duration_sec }])}
      videoRules={videoRules}
    />
  );
}
