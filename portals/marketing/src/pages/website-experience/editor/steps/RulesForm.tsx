import { useFormContext, useWatch } from 'react-hook-form';
import { Box, Stack, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { LIMITS } from '../../component-form';
import { DEVICE_LABEL, FREQUENCIES, FREQUENCY_LABEL, optionsOf, TRIGGER_LABEL } from '../../copy/words';
import { canClose, canConvert, hasFrequency, layerAt, triggersAt } from '../../registry';
import type { ComponentDef, ExperienceFormValues } from '../../types';

interface Props {
  index: number;
  def: ComponentDef;
  /** Campaigns only: an occasion has nothing to convert on. */
  converts: boolean;
}

interface NumberProps {
  name: `components.${number}.${'delay_seconds' | 'scroll_percent' | 'frequency_hours' | 'max_views' | 'dismiss_hours'}`;
  label: string;
  hint?: string;
  range: readonly [number, number];
}

const ROW = { display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } } as const;

function NumberField({ name, label, hint, range: [min, max] }: Readonly<NumberProps>) {
  const { control } = useFormContext<ExperienceFormValues>();
  return <RhfTextField control={control} name={name} type="number" size="small" label={label} hint={hint} slotProps={{ htmlInput: { min, max, inputMode: 'numeric' } }} />;
}

/** What makes it appear, for a component that can wait. */
function TriggerFields({ index, def }: Readonly<Pick<Props, 'index' | 'def'>>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const [placement, trigger] = useWatch({ control, name: [`components.${index}.placement`, `components.${index}.trigger`] });
  const triggers = triggersAt(def, placement);
  if (triggers.length < 2 && triggers[0] !== 'EXIT_INTENT') return null;
  return (
    <Box sx={ROW}>
      <RhfSelect control={control} name={`components.${index}.trigger`} size="small" label={t('marketing.websiteExperience.rule.trigger')} hint={t('marketing.websiteExperience.rule.triggerHint')} options={optionsOf(triggers, TRIGGER_LABEL, t)} disabled={triggers.length < 2} />
      {trigger === 'DELAY' && <NumberField name={`components.${index}.delay_seconds`} label={t('marketing.websiteExperience.rule.delay')} hint={t('marketing.websiteExperience.rule.delayHint')} range={LIMITS.delay} />}
      {trigger === 'SCROLL' && <NumberField name={`components.${index}.scroll_percent`} label={t('marketing.websiteExperience.rule.scroll')} hint={t('marketing.websiteExperience.rule.scrollHint')} range={LIMITS.scroll} />}
    </Box>
  );
}

/** How often one visitor sees it. */
function FrequencyFields({ index }: Readonly<Pick<Props, 'index'>>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const frequency = useWatch({ control, name: `components.${index}.frequency` });
  return (
    <Box sx={ROW}>
      <RhfSelect control={control} name={`components.${index}.frequency`} size="small" label={t('marketing.websiteExperience.rule.frequency')} hint={t('marketing.websiteExperience.rule.frequencyHint')} options={optionsOf(FREQUENCIES, FREQUENCY_LABEL, t)} />
      {frequency === 'ONCE_PER_PERIOD' && <NumberField name={`components.${index}.frequency_hours`} label={t('marketing.websiteExperience.rule.hours')} hint={t('marketing.websiteExperience.rule.hoursHint')} range={LIMITS.hours} />}
      <NumberField name={`components.${index}.max_views`} label={t('marketing.websiteExperience.rule.maxViews')} hint={t('marketing.websiteExperience.rule.maxViewsHint')} range={LIMITS.views} />
    </Box>
  );
}

/** Whether it can be closed, and for how long it then stays away. A dialog always can. */
function CloseFields({ index, def }: Readonly<Pick<Props, 'index' | 'def'>>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const [placement, dismissible] = useWatch({ control, name: [`components.${index}.placement`, `components.${index}.dismissible`] });
  const dialog = layerAt(def, placement) === 'BLOCKING';
  if (!canClose(def, placement)) return null;
  return (
    <Box sx={ROW}>
      {dialog ? (
        <Typography variant="body2" sx={{ color: 'text.secondary', alignSelf: 'center' }}>
          {t('marketing.websiteExperience.rule.dialogCloses')}
        </Typography>
      ) : (
        <RhfSwitch control={control} name={`components.${index}.dismissible`} label={t('marketing.websiteExperience.rule.dismissible')} hint={t('marketing.websiteExperience.rule.dismissibleHint')} />
      )}
      {(dialog || dismissible) && <NumberField name={`components.${index}.dismiss_hours`} label={t('marketing.websiteExperience.rule.dismissHours')} hint={t('marketing.websiteExperience.rule.dismissHoursHint')} range={LIMITS.hours} />}
    </Box>
  );
}

/** On which screens, when and how often a component shows. Only what its type and its place have. */
export default function RulesForm({ index, def, converts }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const oneDevice = def.devices.length === 1;
  return (
    <Stack spacing={1.5} data-testid={`component-rules-${index}`}>
      <RhfSelect
        control={control}
        name={`components.${index}.devices`}
        multiple
        size="small"
        label={t('marketing.websiteExperience.rule.devices')}
        hint={oneDevice ? t('marketing.websiteExperience.rule.oneDevice') : undefined}
        options={optionsOf(def.devices, DEVICE_LABEL, t)}
        disabled={oneDevice}
      />
      <TriggerFields index={index} def={def} />
      {hasFrequency(def) && <FrequencyFields index={index} />}
      <CloseFields index={index} def={def} />
      {converts && canConvert(def) && (
        <RhfSwitch control={control} name={`components.${index}.suppress_after_conversion`} label={t('marketing.websiteExperience.rule.suppress')} hint={t('marketing.websiteExperience.rule.suppressHint')} />
      )}
      {def.intrusive && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('marketing.websiteExperience.rule.intrusive')}
        </Typography>
      )}
    </Stack>
  );
}
