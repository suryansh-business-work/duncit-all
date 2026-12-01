import { useWatch, type Control } from 'react-hook-form';
import { Grid } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../../shared/labels';
import { ASPECT_KEY, FPS_KEY, PRESET_KEY, withCurrent } from '../../../studio/options';
import type { ScenarioForm } from './scenario.types';

const THIRD = { xs: 12, md: 4 } as const;

/** How a run behaves, and what is recorded of it. */
export default function RunSection({ control }: Readonly<{ control: Control<ScenarioForm> }>) {
  const { t } = useTranslation();
  const [record, aspect] = useWatch({ control, name: ['record', 'aspect'] });
  return (
    <SectionCard title={t('simulatorStudio.editor.running')}>
      <Grid container spacing={1}>
        <Grid size={THIRD}>
          <RhfTextField control={control} name="max_seconds" type="number" label={t('simulatorStudio.editor.maxSeconds')} hint={t('simulatorStudio.editor.maxSecondsHint')} />
        </Grid>
        <Grid size={THIRD}>
          <RhfTextField control={control} name="retries" type="number" label={t('simulatorStudio.editor.retries')} hint={t('simulatorStudio.editor.retriesHint')} />
        </Grid>
        <Grid size={THIRD}>
          <RhfSwitch control={control} name="record" label={t('simulatorStudio.run.record')} hint={t('simulatorStudio.run.recordHint')} />
        </Grid>
        {record && (
          <>
            <Grid size={THIRD}>
              <RhfSelect control={control} name="preset" label={t('simulatorStudio.options.preset')} options={optionsOf(PRESET_KEY, t)} />
            </Grid>
            <Grid size={THIRD}>
              <RhfSelect control={control} name="aspect" label={t('simulatorStudio.options.aspect')} options={withCurrent(optionsOf(ASPECT_KEY, t), aspect)} />
            </Grid>
            <Grid size={THIRD}>
              <RhfSelect control={control} name="fps" label={t('simulatorStudio.options.fps')} options={optionsOf(FPS_KEY, t)} />
            </Grid>
          </>
        )}
        <Grid size={12}>
          <RhfTextField control={control} name="narration" label={t('simulatorStudio.editor.narration')} hint={t('simulatorStudio.editor.narrationHint')} multiline minRows={2} />
        </Grid>
      </Grid>
    </SectionCard>
  );
}
