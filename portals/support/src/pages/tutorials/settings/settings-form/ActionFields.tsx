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
        <RhfSwitch control={control} name="allow_share" label={t('support.tutorialSettings.fieldShare')} />
        <RhfSwitch control={control} name="allow_download" label={t('support.tutorialSettings.fieldDownload')} />
        <RhfSwitch control={control} name="allow_save" label={t('support.tutorialSettings.fieldSave')} />
        <RhfSwitch control={control} name="allow_rating" label={t('support.tutorialSettings.fieldRating')} />
        <RhfSwitch control={control} name="allow_comments" label={t('support.tutorialSettings.fieldComments')} />
        <RhfSwitch control={control} name="allow_report" label={t('support.tutorialSettings.fieldReport')} />
        <RhfSwitch control={control} name="show_insights" label={t('support.tutorialSettings.fieldInsights')} />
      </Stack>
    </SectionCard>
  );
}
