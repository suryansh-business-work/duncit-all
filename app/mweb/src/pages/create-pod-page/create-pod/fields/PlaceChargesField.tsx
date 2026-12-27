import { useRef } from 'react';
import {
  Box,
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import SectionHeader from '../../../../components/SectionHeader';
import { useTranslation } from '../../../../i18n/useTranslation';
import type { PodPlaceCharge } from '../create-pod.types';

interface Props {
  value: PodPlaceCharge[];
  onChange: (next: PodPlaceCharge[]) => void;
  helperText?: string;
}

// A new charge starts as one every guest pays: the cautious reading, so a guest
// is never told less than they may have to pay.
const blank: PodPlaceCharge = { label: '', amount: 0, note: '', is_mandatory: true };

/** Which choice is picked; '' while an older charge has not been asked yet. */
const payerOf = (row: PodPlaceCharge) => {
  if (row.is_mandatory == null) return '';
  return row.is_mandatory ? 'everyone' : 'ifUsed';
};

/** Venue-side charges (entry, table, etc.), each said to be for every guest or
 * only for those who use it. Native twin: components/create-pod/PlaceChargesField. */
export default function PlaceChargesField({ value, onChange, helperText }: Readonly<Props>) {
  const { t } = useTranslation();
  // Stable per-row keys (the rows have no id) so edits don't remount inputs and
  // a middle-removal can't shuffle the wrong row — never the array index (S6479).
  const keys = useRef<string[]>([]);
  const seq = useRef(0);
  while (keys.current.length < value.length) {
    seq.current += 1;
    keys.current.push(`charge-${seq.current}`);
  }
  const update = (idx: number, patch: Partial<PodPlaceCharge>) =>
    onChange(value.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  const add = () => onChange([...value, { ...blank }]);
  const remove = (idx: number) => {
    keys.current.splice(idx, 1);
    onChange(value.filter((_, i) => i !== idx));
  };

  return (
    <Box data-testid="place-charges-field">
      <SectionHeader testId="place-charges-field-header" title={t('mweb.createPod.placeCharges')} />
      {helperText && (
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            display: 'block',
            mt: 0.5
          }}>
          {helperText}
        </Typography>
      )}
      <Stack spacing={1.5} sx={{ mt: 1.5 }}>
        {value.map((row, idx) => (
          <Stack
            key={keys.current[idx]}
            spacing={0.5}
            sx={{ p: 1.5, border: 1, borderColor: 'divider', borderRadius: '16px' }}
          >
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { xs: 'stretch', sm: 'center' } }}>
              <TextField
                data-testid={`charge-label-${idx}`}
                label={t('mweb.createPod.chargeLabel')}
                size="small"
                value={row.label}
                onChange={(e) => update(idx, { label: e.target.value })}
                sx={{ flex: 2 }}
                slotProps={{
                  htmlInput: { 'data-testid': `charge-label-${idx}-input` }
                }}
              />
              <TextField
                data-testid={`charge-amount-${idx}`}
                label={t('mweb.createPod.chargeAmount')}
                type="number"
                size="small"
                value={row.amount}
                onChange={(e) => update(idx, { amount: Number(e.target.value) || 0 })}
                sx={{ flex: 1 }}
                slotProps={{
                  htmlInput: { min: 0, max: 100000, 'data-testid': `charge-amount-${idx}-input` }
                }}
              />
              <TextField
                data-testid={`charge-note-${idx}`}
                label={t('mweb.createPod.chargeNote')}
                size="small"
                value={row.note}
                onChange={(e) => update(idx, { note: e.target.value })}
                sx={{ flex: 2 }}
                slotProps={{
                  htmlInput: { 'data-testid': `charge-note-${idx}-input` }
                }}
              />
              <DuncitIconButton data-testid={`charge-remove-${idx}`} aria-label={t('mweb.createPod.removeCharge')} onClick={() => remove(idx)} size="small">
                <DeleteOutlineIcon fontSize="small" />
              </DuncitIconButton>
            </Stack>
            <FormControl>
              <FormLabel id={`${keys.current[idx]}-payer`} sx={{ typography: 'caption' }}>
                {t('mweb.createPod.chargeWhoPays')}
              </FormLabel>
              <RadioGroup
                row
                aria-labelledby={`${keys.current[idx]}-payer`}
                value={payerOf(row)}
                onChange={(_e, payer) => update(idx, { is_mandatory: payer === 'everyone' })}
              >
                <FormControlLabel value="everyone" control={<Radio size="small" />} label={t('mweb.createPod.chargeEveryone')} />
                <FormControlLabel value="ifUsed" control={<Radio size="small" />} label={t('mweb.createPod.chargeOnlyIfUsed')} />
              </RadioGroup>
            </FormControl>
          </Stack>
        ))}
        <DuncitButton data-testid="charge-add" startIcon={<AddIcon />} onClick={add} size="small" sx={{ alignSelf: 'flex-start' }}>
          {t('mweb.createPod.addCharge')}
        </DuncitButton>
      </Stack>
    </Box>
  );
}
