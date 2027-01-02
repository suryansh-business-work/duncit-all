import type { Control } from 'react-hook-form';
import { Box, Card, Divider, Stack, Typography } from '@mui/material';
import { RhfSwitch } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import type { ClubWhatsappTrigger } from '../queries';
import type { SettingsForm, SettingsFormInput } from './whatsapp-settings.types';

interface Props {
  control: Control<SettingsFormInput, unknown, SettingsForm>;
  triggers: SettingsFormInput['triggers'];
  /** The hub's own page: one card, one row each. */
  hub?: boolean;
}

/** Every trigger's label key, spelled out so the copy gates can see each one is used. */
export const TRIGGER_LABEL: Readonly<Record<ClubWhatsappTrigger, string>> = {
  MEMBER_JOINED: 'directory.clubs.whatsapp.trigger.MEMBER_JOINED',
  FREE_BOOKING_CONFIRMED: 'directory.clubs.whatsapp.trigger.FREE_BOOKING_CONFIRMED',
  PAID_BOOKING_CONFIRMED: 'directory.clubs.whatsapp.trigger.PAID_BOOKING_CONFIRMED',
  POD_PUBLISHED: 'directory.clubs.whatsapp.trigger.POD_PUBLISHED',
  POD_SOLD_OUT: 'directory.clubs.whatsapp.trigger.POD_SOLD_OUT',
  ATTENDEE_BACKOUT: 'directory.clubs.whatsapp.trigger.ATTENDEE_BACKOUT',
  REFUND_PROCESSED: 'directory.clubs.whatsapp.trigger.REFUND_PROCESSED',
  POD_CANCELLED: 'directory.clubs.whatsapp.trigger.POD_CANCELLED',
  POD_RESCHEDULED: 'directory.clubs.whatsapp.trigger.POD_RESCHEDULED',
  POD_REMINDER: 'directory.clubs.whatsapp.trigger.POD_REMINDER',
};

const GRID = { display: 'grid', gap: 0.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' } } as const;

/** Each happening the club may announce, on or off on its own. */
export default function TriggersField({ control, triggers, hub = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const switches = triggers.map((entry, index) => (
    <RhfSwitch key={entry.trigger} control={control} name={`triggers.${index}.enabled`} label={t(TRIGGER_LABEL[entry.trigger])} />
  ));
  if (hub) {
    return (
      <Card variant="outlined">
        <Stack divider={<Divider />} sx={{ px: 2, py: 0.5 }}>
          {switches}
        </Stack>
      </Card>
    );
  }
  return (
    <Box>
      <Typography variant="subtitle2" component="h3" sx={{ mb: 1 }}>
        {t('directory.clubs.whatsapp.triggersTitle')}
      </Typography>
      <Box sx={GRID}>{switches}</Box>
    </Box>
  );
}
