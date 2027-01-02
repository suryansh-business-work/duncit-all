import { useMemo } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel, Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { REJECT_REASONS, reasonLabel } from './reasons';

const NOTE_MIN = 5;
const NOTE_MAX = 500;

interface Props {
  busy: boolean;
  onCancel: () => void;
  onSend: (reasons: string[], note: string | null) => void;
}

/** At least one set reason; the description is optional beside it and required for Other. */
export default function HostVenueRejectForm({ busy, onCancel, onSend }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(
    () =>
      z
        .object({
          reasons: z.array(z.enum(REJECT_REASONS)).min(1, t('admin.hostVenueReviews.reasonsRule')),
          note: z.string().trim().max(NOTE_MAX, t('admin.hostVenueReviews.noteRule')),
        })
        .superRefine((values, ctx) => {
          if (values.reasons.includes('OTHER') && values.note.length < NOTE_MIN) {
            ctx.addIssue({ code: 'custom', path: ['note'], message: t('admin.hostVenueReviews.reasonRule') });
          }
        }),
    [t],
  );
  const { control, handleSubmit } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { reasons: [], note: '' },
  });
  const other = useWatch({ control, name: 'reasons' }).includes('OTHER');

  return (
    <form noValidate onSubmit={handleSubmit(({ reasons, note }) => onSend(reasons, note || null))}>
      <Stack spacing={1.5}>
        <Controller
          control={control}
          name="reasons"
          render={({ field, fieldState }) => (
            <FormControl component="fieldset" error={!!fieldState.error}>
              <FormLabel component="legend">{t('admin.hostVenueReviews.reasonsLabel')}</FormLabel>
              <FormGroup>
                {REJECT_REASONS.map((code) => (
                  <FormControlLabel
                    key={code}
                    label={reasonLabel(code, t)}
                    control={
                      <Checkbox
                        checked={field.value.includes(code)}
                        onChange={(_event, checked) =>
                          field.onChange(checked ? [...field.value, code] : field.value.filter((value) => value !== code))
                        }
                      />
                    }
                  />
                ))}
              </FormGroup>
              {fieldState.error ? <FormHelperText>{fieldState.error.message}</FormHelperText> : null}
            </FormControl>
          )}
        />
        <RhfTextField
          control={control}
          name="note"
          label={t(other ? 'admin.hostVenueReviews.reason' : 'admin.hostVenueReviews.reasonOptional')}
          hint={t('admin.hostVenueReviews.reasonHint')}
          required={other}
          multiline
          minRows={3}
        />
        <Stack direction="row" spacing={1}>
          <Button type="submit" variant="contained" color="error" disabled={busy}>
            {t('admin.hostVenueReviews.sendRejection')}
          </Button>
          <Button onClick={onCancel} disabled={busy}>
            {t('shell.common.cancel')}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
