import { Controller, type Control, type FieldErrors } from 'react-hook-form';
import { Checkbox, Collapse, FormControlLabel, FormHelperText, Paper, Stack } from '@mui/material';
import { RhfSwitch } from '@duncit/forms';
import type { BookingCopy, DetailsValues } from '@duncit/earn-meeting';
import { LoadState } from '../LoadState';
import { PolicyConsent } from '../policies/PolicyConsent';
import type { PolicyList } from './details.types';

interface Props {
  control: Control<DetailsValues>;
  errors: FieldErrors<DetailsValues>;
  on: boolean;
  policies: PolicyList;
  copy: BookingCopy;
}

/**
 * The visitor's switch: also create their Duncit account. Off by default.
 * When on, the same age and policy consent every signup door asks for opens
 * under it, and the next step proves their WhatsApp number too.
 */
export function AccountSection({ control, errors, on, policies, copy }: Readonly<Props>) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <RhfSwitch control={control} name="create_account" label={copy.accountSwitch} hint={copy.accountSwitchHelp} />
      <Collapse in={on} unmountOnExit>
        <Stack spacing={1.5} sx={{ pt: 2 }}>
          <Controller
            control={control}
            name="age_confirmed"
            render={({ field }) => (
              <FormControlLabel control={<Checkbox checked={field.value} onChange={(event) => field.onChange(event.target.checked)} />} label={copy.ageLabel} />
            )}
          />
          {errors.age_confirmed ? <FormHelperText error>{errors.age_confirmed.message}</FormHelperText> : null}
          <LoadState loading={policies.loading} error={policies.error} onRetry={policies.reload} loadingLabel={copy.loading} retryLabel={copy.retry} />
          <Controller
            control={control}
            name="accepted_policy_ids"
            render={({ field }) => <PolicyConsent policies={policies.list} value={field.value} onChange={field.onChange} copy={copy} />}
          />
          {errors.accepted_policy_ids ? <FormHelperText error>{errors.accepted_policy_ids.message}</FormHelperText> : null}
        </Stack>
      </Collapse>
    </Paper>
  );
}
