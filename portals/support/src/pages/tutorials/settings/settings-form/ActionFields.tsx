import type { Control } from 'react-hook-form';
import { Stack } from '@mui/material';
import { RhfSwitch } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import type { TutorialSettingsOutput, TutorialSettingsValues } from './settings.types';

interface Props {
  control: Control<TutorialSettingsValues, unknown, TutorialSettingsOutput>;
}

/** Which actions members get on a video, in the app and on mWeb. */
export default function ActionFields({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('support.tutorialSettings.actionsTitle')} subtitle={t('support.tutorialSettings.actionsHint')}>
      <Stack spacing={0.5}>
        <RhfSwitch control={control} name="allow_share" hint={t('support.tutorialSettings.shareAbout')} label={t('support.tutorialSettings.fieldShare')} />
        <RhfSwitch control={control} name="allow_download" hint={t('support.tutorialSettings.downloadAbout')} label={t('support.tutorialSettings.fieldDownload')} />
        <RhfSwitch control={control} name="allow_save" hint={t('support.tutorialSettings.saveAbout')} label={t('support.tutorialSettings.fieldSave')} />
        <RhfSwitch control={control} name="allow_rating" hint={t('support.tutorialSettings.ratingAbout')} label={t('support.tutorialSettings.fieldRating')} />
        <RhfSwitch control={control} name="allow_comments" hint={t('support.tutorialSettings.commentsAbout')} label={t('support.tutorialSettings.fieldComments')} />
        <RhfSwitch control={control} name="allow_report" hint={t('support.tutorialSettings.reportAbout')} label={t('support.tutorialSettings.fieldReport')} />
        <RhfSwitch control={control} name="show_insights" hint={t('support.tutorialSettings.insightsAbout')} label={t('support.tutorialSettings.fieldInsights')} />
      </Stack>
    </SectionCard>
  );
}
