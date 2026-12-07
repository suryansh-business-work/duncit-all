import { Controller, useWatch, type Control } from 'react-hook-form';
import { Alert, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import { DuncitButton } from '@duncit/buttons';
import { slackAlertChannelOptions, type SlackAlertChannel, type SlackAlertEvent, type SlackAlertRoute } from '../alerts';
import type { SlackAlertFormValues } from './useSlackAlertRoutes';
import { useTranslation } from './useTranslation';

export interface SlackAlertEventRowProps {
  event: SlackAlertEvent;
  control: Control<SlackAlertFormValues>;
  channels: readonly SlackAlertChannel[];
  route: SlackAlertRoute | undefined;
  canEdit: boolean;
  testing: boolean;
  onTest: (event: SlackAlertEvent) => void;
}

/** One event: its name, what triggers it, its channel picker and a test send. */
export function SlackAlertEventRow({
  event,
  control,
  channels,
  route,
  canEdit,
  testing,
  onTest,
}: Readonly<SlackAlertEventRowProps>) {
  const { t } = useTranslation();
  // The channel picked in the form right now, saved or not.
  const picked = useWatch({ control, name: event });
  const options = slackAlertChannelOptions(channels, route);
  const selected = options.find((c) => c.id === picked);
  const visible = channels.some((c) => c.id === picked);
  const savedChannel = route?.channel_id ?? '';
  const canTest = canEdit && savedChannel !== '' && savedChannel === picked;
  const label = t(`slackAlerts.event.${event}.label`);
  const fieldId = `slack-alert-${event}`;

  return (
    <Stack spacing={1} sx={{ py: 1.5 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'center' } }}>
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <Typography id={`${fieldId}-title`} variant="subtitle2" sx={{ fontWeight: 700 }}>
            {label}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t(`slackAlerts.event.${event}.hint`)}
          </Typography>
        </Stack>
        <Controller
          name={event}
          control={control}
          render={({ field, fieldState }) => (
            <TextField
              {...field}
              id={fieldId}
              select
              size="small"
              label={t('slackAlerts.channel')}
              disabled={!canEdit}
              // Off is a real choice, so it shows as a value rather than an empty box under the label.
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
              error={Boolean(fieldState.error)}
              helperText={fieldState.error?.message}
              sx={{ width: { xs: '100%', md: 280 } }}
            >
              <MenuItem value="">{t('slackAlerts.off')}</MenuItem>
              {options.map((channel) => (
                <MenuItem key={channel.id} value={channel.id}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <span>{`#${channel.name}`}</span>
                    {channel.is_private && <Chip size="small" variant="outlined" label={t('slackAlerts.private')} />}
                  </Stack>
                </MenuItem>
              ))}
            </TextField>
          )}
        />
        <DuncitButton
          variant="outlined"
          size="small"
          startIcon={<SendIcon />}
          disabled={!canTest || testing}
          onClick={() => onTest(event)}
          aria-label={`${t('slackAlerts.test')}: ${label}`}
          title={canTest ? undefined : t('slackAlerts.testNeedsSave')}
        >
          {testing ? t('slackAlerts.testing') : t('slackAlerts.test')}
        </DuncitButton>
      </Stack>
      {picked !== '' && !visible && <Alert severity="warning">{t('slackAlerts.missing')}</Alert>}
      {visible && selected?.is_member === false && <Alert severity="warning">{t('slackAlerts.notMember')}</Alert>}
    </Stack>
  );
}
