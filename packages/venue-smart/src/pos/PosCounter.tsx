import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { POS_MENU, POS_REGISTERS } from './pos.documents';
import { useVenueSmartCopy } from './shared/copy';
import LoadState from './shared/LoadState';
import { useReread } from '../common/host';
import { useIsPhone } from '../common/phone';
import CloseTill from './register/CloseTill';
import RegisterBar from './register/RegisterBar';
import OpenShiftCard from './register/OpenShiftCard';
import PosDesk from './desk/PosDesk';
import type { ToolTabControl } from './shared/useToolTab';

export interface PosCounterProps {
  venueId: string;
  /** Opens POS settings, where the owner adds a register. */
  onOpenSettings: () => void;
  /** The host's URL-held bills tab, if it keeps one. */
  billsTab?: ToolTabControl;
  /** The bill the desk opens on, if the host's URL names one. */
  openBillId?: string | null;
}

/**
 * The counter for one venue: its registers and menu, then — on the chosen
 * register — the till to open, or the desk to bill from once it is open.
 */
export default function PosCounter({ venueId, onOpenSettings, billsTab, openBillId }: Readonly<PosCounterProps>) {
  const { t } = useVenueSmartCopy();
  const reread = useReread();
  const variables = { venue_id: venueId };
  const registers = useQuery(POS_REGISTERS, { variables, fetchPolicy: 'cache-and-network' });
  const menu = useQuery(POS_MENU, { variables, fetchPolicy: 'cache-and-network' });
  const [pickedId, setPickedId] = useState('');
  const isPhone = useIsPhone();
  const active = (registers.data?.venueRegisters ?? []).filter((register) => register.active);
  const register = active.find((each) => each.id === pickedId) ?? active[0];
  const loading = !registers.data || !menu.data;
  const error = (!registers.data && registers.error) || (!menu.data && menu.error) || null;
  const retry = () => {
    reread(registers.refetch, 'pos.registers')();
    reread(menu.refetch, 'pos.menu')();
  };
  const reloadRegisters = reread(registers.refetch, 'pos.registers');

  return (
    <LoadState loading={loading} error={error} onRetry={retry} testId="pos">
      {register && menu.data ? (
        <Stack spacing={2}>
          <RegisterBar registers={active} register={register} symbol={menu.data.venuePosMenu.currency_symbol} onPick={setPickedId} onClosed={reloadRegisters} />
          {register.open_shift_id ? (
            <PosDesk key={register.id} venueId={venueId} register={register} menu={menu.data.venuePosMenu} billsTab={billsTab} openBillId={openBillId} />
          ) : (
            <OpenShiftCard venueId={venueId} register={register} onOpened={reloadRegisters} />
          )}
          {isPhone && register.open_shift_id ? (
            <CloseTill key={register.open_shift_id} shiftId={register.open_shift_id} symbol={menu.data.venuePosMenu.currency_symbol} onClosed={reloadRegisters} />
          ) : null}
        </Stack>
      ) : (
        <Alert
          severity="info"
          data-testid="pos-no-register"
          action={
            <DuncitButton size="small" color="inherit" onClick={onOpenSettings} data-testid="pos-open-settings">
              {t('venueSmartWebPos.register.openSettings')}
            </DuncitButton>
          }
        >
          {t('venueSmartWebPos.register.none')}
        </Alert>
      )}
    </LoadState>
  );
}
