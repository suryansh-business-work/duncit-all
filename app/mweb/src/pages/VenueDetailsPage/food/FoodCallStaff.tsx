import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { logs } from '@duncit/logs';
import {
  canCallVenueStaff,
  FOOD_TABLE_QR_PARAM,
  foodOrderErrorCode,
  foodTableQrFromParam,
  staffCallErrorKey,
  staffCallResultKey,
} from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import { CALL_VENUE_STAFF, VENUE_TABLE_BY_QR, type CallVenueStaffData, type TableQrVars, type VenueTableByQrData } from './queries';

type Outcome = Readonly<{ ok: boolean; key: string }>;

/**
 * "Call a staff member" for a guest who scanned a table's own QR
 * (`?qr=<token>`). The server says whether the table takes calls: nothing shows
 * without a table link, for a sticker that no longer works, or while the
 * feature or the table's own switch is off.
 * Native twin: components/details/venue-food/FoodCallStaff.
 */
export default function FoodCallStaff({ venueId }: Readonly<{ venueId: string }>) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const qrToken = foodTableQrFromParam(params.get(FOOD_TABLE_QR_PARAM));
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const { data, error } = useQuery<VenueTableByQrData, TableQrVars>(VENUE_TABLE_BY_QR, { variables: { qrToken }, skip: !qrToken });
  const [callStaff, { loading }] = useMutation<CallVenueStaffData, TableQrVars>(CALL_VENUE_STAFF);

  useEffect(() => {
    if (error) logs.mWeb.warn('venueFood', 'tableByQr', { error, venueId });
  }, [error, venueId]);

  const table = data?.venueTableByQr;
  if (!canCallVenueStaff(table, venueId)) return null;

  const call = async () => {
    setOutcome(null);
    try {
      const answer = await callStaff({ variables: { qrToken } });
      setOutcome(answer.data ? { ok: true, key: staffCallResultKey(answer.data.callVenueStaff) } : { ok: false, key: staffCallErrorKey(null) });
    } catch (failure) {
      logs.mWeb.warn('venueFood', 'callStaff', { error: failure, venueId });
      setOutcome({ ok: false, key: staffCallErrorKey(foodOrderErrorCode(failure)) });
    }
  };

  return (
    <Stack spacing={1} sx={{ ...SURFACE_SX, p: 1.5 }} data-testid="venue-food-call-staff">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('mweb.venueFood.callStaff.atTable', { vars: { table: table.table_label } })}
      </Typography>
      <DuncitButton variant="contained" onClick={call} loading={loading} data-testid="venue-food-call-staff-button">
        {t('mweb.venueFood.callStaff.action')}
      </DuncitButton>
      {outcome ? (
        <Alert severity={outcome.ok ? 'success' : 'warning'} role={outcome.ok ? 'status' : 'alert'} data-testid="venue-food-call-staff-result">
          {t(outcome.key)}
        </Alert>
      ) : null}
    </Stack>
  );
}
