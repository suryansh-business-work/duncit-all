import { Box, MenuItem, Stack } from '@mui/material';
import { FormField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { CRM_STAGE_LIMITS, CRM_STAGE_OUTCOMES, CRM_STAGE_PHASES, CRM_STAGE_TONES } from '@duncit/utils';
import StageToneDot from '../../../components/StageToneDot';
import StageNumberField from './StageNumberField';

interface Props {
  index: number;
  /** Funnel half, win chance and days in stage apply to open stages only. */
  open: boolean;
}

const FIELDS_GRID = { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' };

/** One stage's inputs. Each input's test id is `stage-<index>-<field>`. */
export default function StageFieldGrid({ index, open }: Readonly<Props>) {
  const { t } = useTranslation();
  const at = (field: string) => `stages.${index}.${field}`;
  const testId = (field: string) => ({ htmlInput: { 'data-testid': `stage-${index}-${field}` } });

  return (
    <Stack spacing={1.5}>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: FIELDS_GRID }}>
        <FormField name={at('name')} size="small" required label={t('crmFunnel.stages.fields.name')} slotProps={testId('name')} />
        <FormField name={at('outcome')} select size="small" label={t('crmFunnel.stages.fields.outcome')} slotProps={testId('outcome')}>
          {CRM_STAGE_OUTCOMES.map((outcome) => (
            <MenuItem key={outcome} value={outcome}>
              {t(`crmFunnel.stages.outcomeOption.${outcome}`)}
            </MenuItem>
          ))}
        </FormField>
        <FormField name={at('tone')} select size="small" label={t('crmFunnel.stages.fields.tone')} slotProps={testId('tone')}>
          {CRM_STAGE_TONES.map((tone) => (
            <MenuItem key={tone} value={tone}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <StageToneDot tone={tone} />
                <span>{t(`crmFunnel.stages.tone.${tone}`)}</span>
              </Stack>
            </MenuItem>
          ))}
        </FormField>
        {open && (
          <>
            <FormField name={at('phase')} select size="small" label={t('crmFunnel.stages.fields.phase')} slotProps={testId('phase')}>
              {CRM_STAGE_PHASES.map((phase) => (
                <MenuItem key={phase} value={phase}>
                  {t(`crmFunnel.phase.${phase}`)}
                </MenuItem>
              ))}
            </FormField>
            <StageNumberField
              index={index}
              name="probability"
              min={0}
              max={100}
              label={t('crmFunnel.stages.fields.probability')}
              hint={t('crmFunnel.stages.fields.probabilityHint')}
              testId={`stage-${index}-probability`}
            />
            <StageNumberField
              index={index}
              name="target_days"
              min={1}
              max={CRM_STAGE_LIMITS.maxTargetDays}
              label={t('crmFunnel.stages.fields.targetDays')}
              hint={t('crmFunnel.stages.fields.targetDaysHint')}
              testId={`stage-${index}-target_days`}
            />
          </>
        )}
      </Box>
      <FormField name={at('description')} size="small" multiline minRows={2} label={t('crmFunnel.stages.fields.description')} slotProps={testId('description')} />
      <FormField
        name={at('exit_criteria')}
        size="small"
        multiline
        minRows={2}
        label={t('crmFunnel.stages.fields.exitCriteria')}
        hint={t('crmFunnel.stages.fields.exitCriteriaHint')}
        slotProps={testId('exit_criteria')}
      />
    </Stack>
  );
}
