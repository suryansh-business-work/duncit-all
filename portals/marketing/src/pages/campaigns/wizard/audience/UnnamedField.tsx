import { useId } from 'react';
import { Checkbox, FormControl, FormControlLabel, FormHelperText } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';

export interface UnnamedFieldProps {
  value: boolean;
  onChange: (include: boolean) => void;
}

/** Whether a WhatsApp message also goes to people nobody knows the name of. */
export default function UnnamedField({ value, onChange }: Readonly<UnnamedFieldProps>) {
  const { t } = useTranslation();
  const hintId = useId();
  return (
    <FormControl>
      <FormControlLabel
        control={<Checkbox checked={value} onChange={(event) => onChange(event.target.checked)} slotProps={{ input: { 'aria-describedby': hintId } }} />}
        label={t('marketing.campaigns.check.unnamedLabel')}
      />
      <FormHelperText id={hintId}>{t('marketing.campaigns.check.unnamedHint')}</FormHelperText>
    </FormControl>
  );
}
