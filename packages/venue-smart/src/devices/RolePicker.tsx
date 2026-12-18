import { FormControlLabel, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import type { VenueDeviceRole } from '@duncit/gql-types';
import { VENUE_DEVICE_ROLE_COPY, VENUE_DEVICE_ROLE_ORDER } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';

interface Props {
  value: VenueDeviceRole;
  onChange: (role: VenueDeviceRole) => void;
  disabled?: boolean;
  testId: string;
}

/** What a device does, the everyday jobs first, each with its one-line hint. */
export default function RolePicker({ value, onChange, disabled, testId }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const labelId = `${testId}-label`;
  return (
    <Stack spacing={0.5} data-testid={testId}>
      <FormLabel id={labelId}>{t('venueSmartCameras.devices.form.role')}</FormLabel>
      <RadioGroup aria-labelledby={labelId} value={value}>
        {VENUE_DEVICE_ROLE_ORDER.map((role) => (
          <FormControlLabel
            key={role}
            value={role}
            disabled={disabled}
            control={<Radio onChange={() => onChange(role)} />}
            label={
              <Stack>
                <Typography>{t(VENUE_DEVICE_ROLE_COPY[role].labelKey)}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {t(VENUE_DEVICE_ROLE_COPY[role].hintKey)}
                </Typography>
              </Stack>
            }
          />
        ))}
      </RadioGroup>
    </Stack>
  );
}
