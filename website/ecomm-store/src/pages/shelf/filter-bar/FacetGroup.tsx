import { useId, useState } from 'react';
import { Checkbox, FormControlLabel, FormGroup, Stack, TextField, Typography } from '@mui/material';

import { useStoreT } from '../../../i18n';

/** A list longer than this (breeds) can be searched. */
const SEARCHABLE = 12;

export interface FacetOption {
  value: string;
  label: string;
  count: number;
  selected: boolean;
}

interface FacetGroupProps {
  title: string;
  options: FacetOption[];
  onToggle: (value: string) => void;
}

/** One titled group of checkboxes, each with its result count. */
export function FacetGroup({ title, options, onToggle }: Readonly<FacetGroupProps>) {
  const { t } = useStoreT();
  const headingId = useId();
  const [sought, setSought] = useState('');
  const long = options.length > SEARCHABLE;
  const wanted = sought.trim().toLowerCase();
  const shown = long ? options.filter((option) => option.label.toLowerCase().includes(wanted)) : options;
  return (
    <Stack spacing={0.5} component="fieldset" sx={{ border: 0, p: 0, m: 0 }} aria-labelledby={headingId}>
      <Typography id={headingId} component="legend" variant="subtitle1" sx={{ fontWeight: 800 }}>
        {title}
      </Typography>
      {long ? <TextField size="small" value={sought} onChange={(event) => setSought(event.target.value)} placeholder={t('ecommStore.filters.find', { vars: { name: title } })} slotProps={{ htmlInput: { 'aria-label': t('ecommStore.filters.find', { vars: { name: title } }) } }} sx={{ py: '8px' }} /> : null}
      {shown.length === 0 ? <Typography role="status" sx={{ py: '8px' }}>{t('ecommStore.filters.noneFound')}</Typography> : null}
      <FormGroup>
        {shown.map((option) => (
          <FormControlLabel
            key={option.value}
            control={<Checkbox checked={option.selected} onChange={() => onToggle(option.value)} size="small" />}
            label={
              <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
                <Typography variant="body2">{option.label}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {`(${option.count})`}
                </Typography>
              </Stack>
            }
            sx={{ minHeight: 40 }}
          />
        ))}
      </FormGroup>
    </Stack>
  );
}
