import { Controller, type Control, useWatch } from 'react-hook-form';
import { Card, CardContent, Chip, FormControlLabel, Stack, Switch, TextField, Typography } from '@mui/material';

import { useTranslation } from '../../i18n';
import { eventLabel, LIMITS, MESSAGE_PLACEHOLDERS } from '../../labels';
import type { EventChannel } from '../../types';
import type { ChannelMapValues } from './channel-map-form.types';

interface Props {
  index: number;
  channel: EventChannel;
  control: Control<ChannelMapValues>;
}

/** One event: does it email, can it go on OpenWA, and the WhatsApp message when it does. */
export default function ChannelEventRow({ index, channel, control }: Readonly<Props>) {
  const { t } = useTranslation();
  const ns = 'onboardingIntegrations.channels';
  const label = eventLabel(t, channel.event);
  const openwa = useWatch({ control, name: `events.${index}.openwa` });

  return (
    <Card variant="outlined" data-testid={`channel-${channel.event}`}>
      <CardContent>
        <Stack spacing={1.5}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
            <Typography variant="subtitle2" component="h3">
              {label}
            </Typography>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              {channel.email && <Chip size="small" label={t(`${ns}.email`)} />}
              {channel.replaces_aisensy && openwa && <Chip size="small" color="warning" label={t(`${ns}.replacesAisensy`)} />}
              {channel.openwa_available ? (
                <Controller
                  name={`events.${index}.openwa`}
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      label={t(`${ns}.openwa`)}
                      control={
                        <Switch
                          checked={field.value}
                          onChange={(event) => field.onChange(event.target.checked)}
                          slotProps={{ input: { 'aria-label': t(`${ns}.openwaAria`, { vars: { event: label } }), 'data-testid': `openwa-${channel.event}` } as Record<string, string> }}
                        />
                      }
                    />
                  )}
                />
              ) : (
                <Chip size="small" variant="outlined" label={t(`${ns}.emailOnly`)} />
              )}
            </Stack>
          </Stack>
          {channel.openwa_available && openwa && (
            <Controller
              name={`events.${index}.openwa_text`}
              control={control}
              render={({ field, fieldState }) => (
                <TextField
                  {...field}
                  label={t(`${ns}.message`)}
                  multiline
                  minRows={2}
                  size="small"
                  error={Boolean(fieldState.error)}
                  helperText={fieldState.error?.message ?? t(`${ns}.messageHint`, { vars: { placeholders: MESSAGE_PLACEHOLDERS.join(' ') } })}
                  slotProps={{ htmlInput: { maxLength: LIMITS.messageMax, 'data-testid': `openwa-text-${channel.event}` } }}
                />
              )}
            />
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
