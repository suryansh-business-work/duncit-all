import { useWatch, type Control } from 'react-hook-form';
import { Grid } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { optionsOf } from '../../../shared/labels';
import { NONE } from '../../../studio/options';
import { FIND_BY_KEY } from './actions';
import type { StepForm } from './step.types';

const HALF = { xs: 12, sm: 6 } as const;

interface Props {
  control: Control<StepForm>;
  /** The step also works on no element at all. */
  optional: boolean;
}

/** Which element a step acts on. What a person would call it comes first; a selector is the last resort. */
export default function TargetFields({ control, optional }: Readonly<Props>) {
  const { t } = useTranslation();
  const findBy = useWatch({ control, name: 'find_by' });
  const none = { value: NONE, label: t('simulatorStudio.step.findNothing'), disabled: !optional };
  return (
    <>
      <Grid size={HALF}>
        <RhfSelect
          control={control}
          name="find_by"
          label={t('simulatorStudio.step.findBy')}
          hint={t('simulatorStudio.step.findByHint')}
          options={[none, ...optionsOf(FIND_BY_KEY, t)]}
        />
      </Grid>
      {findBy !== NONE && (
        <>
          <Grid size={HALF}>
            <RhfTextField control={control} name="find_value" label={t('simulatorStudio.step.findValue')} required />
          </Grid>
          {findBy === 'role' && (
            <Grid size={HALF}>
              <RhfTextField control={control} name="find_name" label={t('simulatorStudio.step.findName')} hint={t('simulatorStudio.step.findNameHint')} />
            </Grid>
          )}
          <Grid size={HALF}>
            <RhfTextField control={control} name="nth" type="number" label={t('simulatorStudio.step.nth')} hint={t('simulatorStudio.step.nthHint')} />
          </Grid>
          <Grid size={HALF}>
            <RhfSwitch control={control} name="exact" label={t('simulatorStudio.step.exact')} />
          </Grid>
        </>
      )}
    </>
  );
}
