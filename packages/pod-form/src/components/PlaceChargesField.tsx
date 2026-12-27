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
import type { PodPlaceCharge } from '../types';
import { useTranslation } from '../i18n/useTranslation';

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

export default function PlaceChargesField({ value, onChange, helperText }: Readonly<Props>) {
  const { t } = useTranslation();
  // Stable per-row keys — never the array index (S6479). Grow with the list by
  // position and survive edits so a row's inputs aren't remounted (losing focus).
  const keysRef = useRef<string[]>([]);
  const nextKeyRef = useRef(0);
  if (keysRef.current.length !== value.length) {
    keysRef.current = value.map((_, i) => keysRef.current[i] ?? `place-charge-${nextKeyRef.current++}`);
  }
  const rows = value.map((row, i) => ({ row, key: keysRef.current[i] }));

  const update = (idx: number, patch: Partial<PodPlaceCharge>) => {
    const next = value.map((row, i) => (i === idx ? { ...row, ...patch } : row));
    onChange(next);
  };
  const add = () => onChange([...value, { ...blank }]);
  const remove = (idx: number) => onChange(value.filter((_, i) => i !== idx));

  return (
    <Box>
      <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
        {t('podForm.placeChargesField.title')}
      </Typography>
      {helperText && (
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            display: 'block',
            mb: 1
          }}>
          {helperText}
        </Typography>
      )}
      <Stack spacing={1.5}>
        {rows.map(({ row, key }, idx) => (
          <Stack key={key} spacing={0.5}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1}
              sx={{
                alignItems: { xs: 'stretch', sm: 'center' }
              }}
            >
              <TextField
                label={t('podForm.placeChargesField.label')}
                size="small"
                value={row.label}
                onChange={(e) => update(idx, { label: e.target.value })}
                sx={{ flex: 2 }}
              />
              <TextField
                label={t('podForm.common.amount')}
                type="number"
                size="small"
                value={row.amount}
                onChange={(e) => update(idx, { amount: Number(e.target.value) || 0 })}
                sx={{ flex: 1 }}
                slotProps={{
                  htmlInput: { min: 0, max: 100000 }
                }}
              />
              <TextField
                label={t('podForm.placeChargesField.note')}
                size="small"
                value={row.note}
                onChange={(e) => update(idx, { note: e.target.value })}
                sx={{ flex: 2 }}
              />
              <DuncitIconButton aria-label={t('podForm.common.remove')} onClick={() => remove(idx)} size="small">
                <DeleteOutlineIcon fontSize="small" />
              </DuncitIconButton>
            </Stack>
            <FormControl>
              <FormLabel id={`${key}-payer`} sx={{ typography: 'caption' }}>
                {t('podForm.placeChargesField.whoPays')}
              </FormLabel>
              <RadioGroup
                row
                aria-labelledby={`${key}-payer`}
                value={payerOf(row)}
                onChange={(_e, payer) => update(idx, { is_mandatory: payer === 'everyone' })}
              >
                <FormControlLabel value="everyone" control={<Radio size="small" />} label={t('podForm.placeChargesField.everyone')} />
                <FormControlLabel value="ifUsed" control={<Radio size="small" />} label={t('podForm.placeChargesField.onlyIfUsed')} />
              </RadioGroup>
            </FormControl>
          </Stack>
        ))}
        <DuncitButton startIcon={<AddIcon />} onClick={add} size="small" sx={{ alignSelf: 'flex-start' }}>
          {t('podForm.placeChargesField.addCharge')}
        </DuncitButton>
      </Stack>
    </Box>
  );
}
