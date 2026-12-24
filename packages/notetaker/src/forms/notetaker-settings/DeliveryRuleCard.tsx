import { useWatch, type Control } from 'react-hook-form';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import { Grid, IconButton, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import {
  NOTETAKER_DELIVERY_CHANNELS,
  NOTETAKER_DELIVERY_CONTENTS,
  NOTETAKER_DELIVERY_LIMITS,
  NOTETAKER_DELIVERY_SCHEDULES,
  NOTETAKER_DELIVERY_TRIGGERS,
  type NotetakerSettingsFormOutput,
  type NotetakerSettingsFormValues,
} from './notetaker-settings.types';

interface Props {
  control: Control<NotetakerSettingsFormValues, unknown, NotetakerSettingsFormOutput>;
  /** The console's place in `sources`. */
  index: number;
  /** The rule's place in that console's rules. */
  position: number;
  onRemove: () => void;
}

/** One send rule: what to send, to whom, on which channel, after what and when. */
export default function DeliveryRuleCard({ control, index, position, onRemove }: Readonly<Props>) {
  const { t } = useTranslation();
  const base = `sources.${index}.deliveries.${position}` as const;
  const channel = useWatch({ control, name: `${base}.channel` });
  const schedule = useWatch({ control, name: `${base}.schedule` });
  const label = useWatch({ control, name: `${base}.label` });
  const options = <K extends string>(group: string, values: readonly K[]) => values.map((value) => ({ value, label: t(`notetaker.delivery.${group}Option.${value}`) }));
  const number = position + 1;
  const channelKey = String(channel).toLowerCase();
  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid={`notetaker-rule-${index}-${position}`} component="section" aria-label={t('notetaker.delivery.ruleTitle', { vars: { n: number, label: label ? String(label) : '' } })}>
      <Stack spacing={2}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="subtitle2" component="h4">
            {t('notetaker.delivery.ruleTitle', { vars: { n: number, label: label ? String(label) : '' } })}
          </Typography>
          <Tooltip title={t('notetaker.delivery.remove', { vars: { n: number } })}>
            <IconButton size="small" onClick={onRemove} aria-label={t('notetaker.delivery.remove', { vars: { n: number } })}>
              <DeleteOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
        <Grid container spacing={2} sx={{ alignItems: 'flex-start' }}>
          <Grid size={{ xs: 12, md: 8 }}>
            <RhfTextField control={control} name={`${base}.label`} fullWidth label={t('notetaker.delivery.label')} hint={t('notetaker.delivery.labelHint')} />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <RhfSwitch control={control} name={`${base}.enabled`} label={t('notetaker.delivery.enabled')} hint={t('notetaker.delivery.enabledHint')} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <RhfSelect control={control} name={`${base}.channel`} options={options('channel', NOTETAKER_DELIVERY_CHANNELS)} label={t('notetaker.delivery.channel')} hint={t('notetaker.delivery.channelHint')} />
          </Grid>
          <Grid size={{ xs: 12, md: 6 }}>
            <RhfSelect control={control} name={`${base}.content`} options={options('content', NOTETAKER_DELIVERY_CONTENTS)} label={t('notetaker.delivery.content')} hint={t('notetaker.delivery.contentHint')} />
          </Grid>
        </Grid>
        <RhfTextField
          control={control}
          name={`${base}.targets`}
          multiline
          minRows={2}
          fullWidth
          label={t(`notetaker.delivery.targets.${channelKey}`)}
          hint={t(`notetaker.delivery.targetsHint.${channelKey}`, { vars: { max: NOTETAKER_DELIVERY_LIMITS.targetsMax } })}
        />
        {channel === 'EMAIL' && <RhfSwitch control={control} name={`${base}.include_owner`} label={t('notetaker.delivery.includeOwner')} hint={t('notetaker.delivery.includeOwnerHint')} />}
        {channel === 'WHATSAPP' && (
          <RhfTextField control={control} name={`${base}.whatsapp_campaign`} fullWidth label={t('notetaker.delivery.campaign')} hint={t('notetaker.delivery.campaignHint')} />
        )}
        <Grid container spacing={2} sx={{ alignItems: 'flex-start' }}>
          <Grid size={{ xs: 12, md: 4 }}>
            <RhfSelect control={control} name={`${base}.trigger`} options={options('trigger', NOTETAKER_DELIVERY_TRIGGERS)} label={t('notetaker.delivery.trigger')} hint={t('notetaker.delivery.triggerHint')} />
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <RhfSelect control={control} name={`${base}.schedule`} options={options('schedule', NOTETAKER_DELIVERY_SCHEDULES)} label={t('notetaker.delivery.schedule')} hint={t('notetaker.delivery.scheduleHint')} />
          </Grid>
          {schedule === 'DELAY' && (
            <Grid size={{ xs: 12, md: 4 }}>
              <RhfTextField
                control={control}
                name={`${base}.delay_minutes`}
                type="number"
                fullWidth
                label={t('notetaker.delivery.delay')}
                hint={t('notetaker.validation.number', { vars: { min: 1, max: NOTETAKER_DELIVERY_LIMITS.delayMax } })}
                slotProps={{ htmlInput: { min: 1, max: NOTETAKER_DELIVERY_LIMITS.delayMax, step: 1, inputMode: 'numeric' } }}
              />
            </Grid>
          )}
          {schedule === 'AT_TIME' && (
            <Grid size={{ xs: 12, md: 4 }}>
              <RhfTextField
                control={control}
                name={`${base}.at_time`}
                type="time"
                fullWidth
                label={t('notetaker.delivery.atTime')}
                hint={t('notetaker.delivery.atTimeHint')}
                slotProps={{ inputLabel: { shrink: true } }}
              />
            </Grid>
          )}
        </Grid>
      </Stack>
    </Paper>
  );
}
