import { useId, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';

import { usePincode } from '../../lib/usePincode';
import { useStoreT } from '../../i18n';
import { LocateMeButton } from './LocateMeButton';
import { PincodeServiceability } from './PincodeServiceability';
import { makePincodeSchema, type PincodeValues } from './pincode.types';

/** Over the cookie notice (z-index 2147483000 in @duncit/brand), which would cover the buttons; the notice is answered next. */
const ASKING_SX = { zIndex: 2147483001 } as const;

interface PincodeDialogProps {
  open: boolean;
  onClose: () => void;
  /** Asked by the store itself on a visit: the location button leads, and a location it finds is saved at once. */
  asking?: boolean;
}

/**
 * Where to deliver: a 6-digit pincode, remembered in this browser. It can be
 * typed or found from the device's location; while the operator keeps a
 * serviceable-pincode list the dialog says whether the store delivers there.
 */
export function PincodeDialog({ open, onClose, asking = false }: Readonly<PincodeDialogProps>) {
  const { t } = useStoreT();
  const titleId = useId();
  const [pincode, setPincode] = usePincode();
  const schema = useMemo(() => makePincodeSchema(t), [t]);
  const { control, handleSubmit, setValue, watch } = useForm<PincodeValues>({
    resolver: zodResolver(schema),
    values: { pincode },
  });
  const typed = watch('pincode');
  const save = (next: string) => {
    setPincode(next);
    onClose();
  };
  const submit = handleSubmit((values) => save(values.pincode));
  const fill = (found: string) => setValue('pincode', found, { shouldValidate: true, shouldDirty: true });
  const locate = <LocateMeButton leading={asking} onPincode={asking ? save : fill} />;
  return (
    <Dialog open={open} onClose={onClose} aria-labelledby={titleId} fullWidth maxWidth="xs" sx={asking ? ASKING_SX : undefined}>
      <Stack component="form" onSubmit={submit} noValidate data-testid="pincode-form">
        <DialogTitle id={titleId} sx={{ typography: 'h3', pb: 1 }}>{t(asking ? 'ecommStore.deliverTo.askTitle' : 'ecommStore.deliverTo.title')}</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            {asking ? (
              <>
                <Typography color="text.secondary">{t('ecommStore.deliverTo.askBody')}</Typography>
                {locate}
              </>
            ) : null}
            <RhfTextField
              control={control}
              name="pincode"
              label={t('ecommStore.deliverTo.pincode')}
              hint={t('ecommStore.deliverTo.hint')}
              autoComplete="postal-code"
              slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 6 } }}
              data-testid="pincode-input"
            />
            <PincodeServiceability pincode={typed} />
            {asking ? null : locate}
          </Stack>
        </DialogContent>
        <DialogActions disableSpacing sx={{ px: 3, pb: 3, gap: '8px', flexDirection: { xs: 'column-reverse', sm: 'row' }, alignItems: { xs: 'stretch', sm: 'center' } }}>
          <DuncitButton onClick={onClose} data-testid="pincode-cancel">
            {t(asking ? 'ecommStore.deliverTo.askLater' : 'ecommStore.common.cancel')}
          </DuncitButton>
          <DuncitButton type="submit" variant="contained" data-testid="pincode-save">
            {t('ecommStore.deliverTo.save')}
          </DuncitButton>
        </DialogActions>
      </Stack>
    </Dialog>
  );
}
