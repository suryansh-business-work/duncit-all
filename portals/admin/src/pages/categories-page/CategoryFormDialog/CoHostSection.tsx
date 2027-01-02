import { Box, FormControlLabel, FormHelperText, MenuItem, Stack, Switch, TextField } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { CO_HOST_LIMITS, MIN_PAX_CEILING, MIN_PAX_FLOOR, clampMinPax, type DialogState } from './constants';
import type { CategoryFieldErrors } from '../category/category.validation';

interface Props {
  dialog: DialogState;
  setDialog: (d: DialogState | null) => void;
  errors?: CategoryFieldErrors;
}

/** Min pax + co-hosting controls, configured per SUB-category. */
export default function CoHostSection({ dialog, setDialog, errors = {} }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <TextField
        label={t('admin.categories.minPax')}
        type="number"
        value={dialog.form.min_pax}
        onChange={(e) =>
          setDialog({
            ...dialog,
            form: { ...dialog.form, min_pax: clampMinPax(e.target.value) },
          })
        }
        error={!!errors.min_pax}
        helperText={errors.min_pax ?? `The fewest people this activity needs (a doubles game needs 4). A host sizing a pod here cannot go below it. 0 = no minimum. Max ${MIN_PAX_CEILING}.`}
        sx={{ maxWidth: 320 }}
        data-testid="category-form-min-pax"
        slotProps={{
          htmlInput: { min: MIN_PAX_FLOOR, max: MIN_PAX_CEILING, 'aria-label': 'Min number of pax allowed' }
        }}
      />
      <Box>
        <FormControlLabel
          control={
            <Switch
              checked={dialog.form.allow_co_hosts}
              onChange={(e) =>
                setDialog({
                  ...dialog,
                  form: { ...dialog.form, allow_co_hosts: e.target.checked },
                })
              }
              slotProps={{
                input: { 'aria-label': 'Allow Co-Hosts', 'aria-describedby': 'category-co-hosts-hint', 'data-testid': 'category-form-allow-co-hosts' } as Record<string, string>
              }}
            />
          }
          label={t('admin.categories.allowCoHosts')}
        />
        <FormHelperText id="category-co-hosts-hint">{t('admin.categories.allowCoHostsHint')}</FormHelperText>
      </Box>
      {dialog.form.allow_co_hosts && (
        <TextField
          label={t('admin.categories.maxCoHosts')}
          select
          value={dialog.form.max_co_hosts}
          onChange={(e) =>
            setDialog({
              ...dialog,
              form: { ...dialog.form, max_co_hosts: Number(e.target.value) },
            })
          }
          error={!!errors.max_co_hosts}
          helperText={errors.max_co_hosts ?? t('admin.categories.maxCoHostsHint')}
          sx={{ maxWidth: 260 }}
          data-testid="category-form-max-co-hosts"
        >
          {CO_HOST_LIMITS.map((n) => (
            <MenuItem key={n} value={n} data-testid={`category-form-max-co-hosts-${n}`}>
              {n}
            </MenuItem>
          ))}
        </TextField>
      )}
    </Stack>
  );
}
