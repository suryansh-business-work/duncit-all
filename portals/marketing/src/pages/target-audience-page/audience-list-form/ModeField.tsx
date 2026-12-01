import { FormControl, FormControlLabel, FormHelperText, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { Controller, type Control } from 'react-hook-form';
import { useTranslation } from '@duncit/app-settings';
import { AUDIENCE_MODES, modeLabel, modeText } from '../../audiences-page/mode';
import type { AudienceListFormValues } from './audience-list.types';

/** How the list updates after it is saved. Said once, here: it cannot be changed later. */
export default function ModeField({ control }: Readonly<{ control: Control<AudienceListFormValues> }>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name="mode"
      render={({ field }) => (
        <FormControl>
          <FormLabel id="audience-mode-label">{t('marketing.audiences.mode.label')}</FormLabel>
          <RadioGroup aria-labelledby="audience-mode-label" value={field.value} onChange={field.onChange} onBlur={field.onBlur}>
            {AUDIENCE_MODES.map((mode) => (
              <FormControlLabel
                key={mode}
                value={mode}
                control={<Radio />}
                sx={{ alignItems: 'flex-start', my: 0.5 }}
                label={
                  <Stack sx={{ pt: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {modeLabel(t, mode)}
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {modeText(t, mode)}
                    </Typography>
                  </Stack>
                }
              />
            ))}
          </RadioGroup>
          <FormHelperText>{t('marketing.audiences.mode.hint')}</FormHelperText>
        </FormControl>
      )}
    />
  );
}
