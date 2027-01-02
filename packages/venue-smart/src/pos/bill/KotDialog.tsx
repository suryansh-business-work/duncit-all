import { useCallback, useEffect } from 'react';
import { useMutation } from '@apollo/client/react';
import { List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import { DuncitButton } from '@duncit/buttons';
import { fireAndForget } from '@duncit/logs';
import { REPRINT_KOT } from '../pos.mutations';
import { useVenueSmartCopy } from '../shared/copy';
import LoadState from '../shared/LoadState';
import { useSmartHost } from '../../common/host';
import { onPhone, softButtonSx } from '../../common/phone';
import PosDialog from '../shared/PosDialog';

/** POS stations' shared words. */
const STATION_KEY = { KITCHEN: 'venueSmartWebPos.common.kitchen', BAR: 'venueSmartWebPos.common.bar' } as const;

/**
 * A kitchen ticket printed again: the server hands it back (nothing new goes
 * to the kitchen) and the browser's print prints it (only the ticket).
 */
export default function KotDialog({ kotId, onClose }: Readonly<{ kotId: string; onClose: () => void }>) {
  const { t } = useVenueSmartCopy();
  const { logger } = useSmartHost();
  const [reprint, { data, error }] = useMutation(REPRINT_KOT);
  const load = useCallback(
    () => fireAndForget(reprint({ variables: { kot_id: kotId } }), logger, 'venue-smart', 'pos.reprint'),
    [kotId, reprint, logger],
  );
  useEffect(load, [load]);
  const kot = data?.reprintVenuePosKot;
  return (
    <PosDialog open title={t('venueSmartWebPos.kot.title', { vars: { no: kot?.kot_no ?? '' } })} onClose={onClose} testId="kot-dialog" printable>
      <LoadState loading={!kot} error={kot ? null : error} onRetry={load} testId="kot">
        {kot ? (
          <Stack spacing={1.5}>
            <Typography variant="body2" color="text.secondary">
              {`${t('venueSmartWebPos.kot.station')}: ${t(STATION_KEY[kot.station])} · ${kot.order_no}${kot.table_label ? ` · ${kot.table_label}` : ''}`}
            </Typography>
            {kot.note ? <Typography data-testid="kot-note">{t('venueSmartOrders.card.note', { vars: { note: kot.note } })}</Typography> : null}
            <List dense disablePadding>
              {kot.lines.map((line) => (
                <ListItem key={line.line_id} disableGutters>
                  <ListItemText primary={`${line.qty} × ${line.name}`} secondary={[line.size, ...line.modifiers, line.note].filter(Boolean).join(' · ') || null} />
                </ListItem>
              ))}
            </List>
            <Stack direction="row" sx={[{ justifyContent: 'flex-end', gap: 1 }, onPhone({ flexDirection: 'column-reverse' })]} data-no-print>
              <DuncitButton onClick={onClose} data-testid="kot-close">
                {t('venueSmartWebPos.common.close')}
              </DuncitButton>
              <DuncitButton variant="contained" startIcon={<PrintIcon />} onClick={() => globalThis.print()} sx={softButtonSx} data-testid="kot-print">
                {t('venueSmartWebPos.kot.print')}
              </DuncitButton>
            </Stack>
          </Stack>
        ) : null}
      </LoadState>
    </PosDialog>
  );
}
