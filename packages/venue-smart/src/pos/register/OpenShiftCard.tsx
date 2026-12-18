import { useMutation } from '@apollo/client/react';
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { notifySuccess } from '@duncit/dialogs';
import { OpenShiftForm, type OpenShiftValues } from '../forms/shift';
import { OPEN_SHIFT } from '../pos.mutations';
import type { PosRegister } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { paiseOf } from '../shared/moneyRules';
import { usePosWrite } from '../shared/usePosWrite';
import OpeningChecks from './OpeningChecks';

interface Props {
  venueId: string;
  register: PosRegister;
  onOpened: () => void;
}

/** A closed till: count the drawer, open the till, then bill. */
export default function OpenShiftCard({ venueId, register, onOpened }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const write = usePosWrite();
  const [openShift] = useMutation(OPEN_SHIFT);

  const submit = async (values: OpenShiftValues) => {
    const opening = values.opening_cash.trim() === '' ? undefined : paiseOf(values.opening_cash);
    const opened = await write.run(`open:${register.id}`, (opId) =>
      openShift({ variables: { input: { register_id: register.id, client_op_id: opId, opening_cash_paise: opening } } }),
    );
    if (!opened) return;
    notifySuccess(t('venueSmartWebPos.shift.opened'));
    onOpened();
  };

  return (
    <Card variant="outlined" data-testid="pos-open-shift">
      <CardContent>
        <Stack spacing={2} sx={{ maxWidth: (theme) => theme.breakpoints.values.sm }}>
          <Typography variant="h6" component="h2">
            {t('venueSmartWebPos.shift.openTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('venueSmartWebPos.shift.openBody')}
          </Typography>
          <OpeningChecks venueId={venueId} register={register} />
          <OpenShiftForm onSubmit={submit} />
        </Stack>
      </CardContent>
    </Card>
  );
}
