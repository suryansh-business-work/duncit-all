import { useFieldArray } from 'react-hook-form';
import { Box, Grid, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { PLATFORMS, PLATFORM_LABEL } from '../../social-accounts-page/copy';
import ChipsField from '../../social-accounts-page/planner/ChipsField';
import { SETTINGS_LIMITS, cleanHashtag, type SettingsControl } from './calendar-settings.types';

/** Everything is typed here: what is offered elsewhere is what this keeps. */
const NO_OPTIONS: string[] = [];

interface Props {
  control: SettingsControl;
  disabled: boolean;
}

/** The labels offered for posts. */
export function LabelsSection({ control, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.planner.sectionLabels')} subtitle={t('marketing.planner.sectionLabelsBody')}>
      <ChipsField control={control} name="labels" label={t('marketing.planner.labels')} hint={t('marketing.planner.labelsAddHint')} options={NO_OPTIONS} disabled={disabled} testId="settings-labels" />
    </SectionCard>
  );
}

/** Sets of hashtags, each under its own name. */
export function HashtagsSection({ control, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({ control, name: 'hashtag_groups' });
  return (
    <SectionCard title={t('marketing.planner.sectionHashtags')} subtitle={t('marketing.planner.sectionHashtagsBody')}>
      <Stack spacing={1.5}>
        {fields.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('marketing.planner.noGroups')}
          </Typography>
        )}
        {fields.map((row, index) => (
          <Stack key={row.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start' }} data-testid="settings-hashtag-group">
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <RhfTextField control={control} name={`hashtag_groups.${index}.name`} size="small" label={t('marketing.planner.groupName')} disabled={disabled} />
              <ChipsField
                control={control}
                name={`hashtag_groups.${index}.hashtags`}
                label={t('marketing.planner.groupHashtags')}
                hint={t('marketing.planner.groupHashtagsHint')}
                options={NO_OPTIONS}
                clean={cleanHashtag}
                disabled={disabled}
                testId={`settings-hashtags-${index}`}
              />
            </Box>
            <DuncitIconButton aria-label={t('marketing.planner.removeItem', { vars: { item: row.name } })} disabled={disabled} onClick={() => remove(index)}>
              <DeleteOutlineIcon />
            </DuncitIconButton>
          </Stack>
        ))}
        <Box>
          <DuncitButton
            size="small"
            variant="outlined"
            startIcon={<AddIcon />}
            disabled={disabled || fields.length >= SETTINGS_LIMITS.groups}
            onClick={() => append({ name: '', hashtags: [] })}
            data-testid="settings-group-add"
          >
            {t('marketing.planner.addGroup')}
          </DuncitButton>
        </Box>
      </Stack>
    </SectionCard>
  );
}

/** How many posts each network should get in a week. */
export function GoalsSection({ control, disabled }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('marketing.planner.sectionGoals')} subtitle={t('marketing.planner.sectionGoalsBody')}>
      <Grid container spacing={1}>
        {PLATFORMS.map((platform) => (
          <Grid key={platform} size={{ xs: 12, sm: 6 }}>
            <RhfTextField
              control={control}
              name={`weekly_goals.${platform}`}
              type="number"
              size="small"
              label={t('marketing.planner.goalFor', { vars: { network: t(PLATFORM_LABEL[platform]) } })}
              disabled={disabled}
            />
          </Grid>
        ))}
      </Grid>
    </SectionCard>
  );
}
