import { IconButton, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import BlockIcon from '@mui/icons-material/Block';
import type { PosLine } from '../pos.types';
import { useVenueSmartCopy } from '../shared/copy';
import { showPaise } from '../shared/money';

interface Props {
  lines: readonly PosLine[];
  symbol: string;
  /** The bill can still change (open or held). */
  editable: boolean;
  busy: boolean;
  onQty: (line: PosLine, qty: number) => void;
  onVoid: (line: PosLine) => void;
}

const detailOf = (line: PosLine): string =>
  [line.size, ...line.modifiers.map((pick) => pick.name), line.note].filter(Boolean).join(' · ');

/**
 * The bill's items. One not yet sent goes up and down (to nothing); one the
 * kitchen has can only be voided, with approval when the register asks.
 */
export default function BillLines({ lines, symbol, editable, busy, onQty, onVoid }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  if (lines.length === 0) return <Typography color="text.secondary">{t('venueSmartWebPos.bill.empty')}</Typography>;
  return (
    <List dense disablePadding data-testid="pos-bill-lines">
      {lines.map((line) => {
        const status = (line.voided && t('venueSmartWebPos.bill.voided')) || (line.sent && t('venueSmartWebPos.bill.sent')) || '';
        const changeable = editable && !line.sent && !line.voided;
        return (
          <ListItem key={line.id} disableGutters data-testid={`pos-line-${line.id}`} sx={{ opacity: (theme) => (line.voided ? theme.palette.action.disabledOpacity : 1) }}>
            <ListItemText
              primary={`${line.qty} × ${line.name}`}
              secondary={[detailOf(line), status].filter(Boolean).join(' · ') || null}
              sx={{ textDecoration: line.voided ? 'line-through' : 'none' }}
            />
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              {changeable ? (
                <>
                  <IconButton size="small" disabled={busy} onClick={() => onQty(line, line.qty - 1)} aria-label={t(line.qty === 1 ? 'venueSmartWebPos.bill.remove' : 'venueSmartWebPos.bill.qtyLess', { vars: { name: line.name } })}>
                    <RemoveIcon fontSize="small" />
                  </IconButton>
                  <IconButton size="small" disabled={busy} onClick={() => onQty(line, line.qty + 1)} aria-label={t('venueSmartWebPos.bill.qtyMore', { vars: { name: line.name } })}>
                    <AddIcon fontSize="small" />
                  </IconButton>
                </>
              ) : null}
              {editable && line.sent && !line.voided ? (
                <IconButton size="small" disabled={busy} onClick={() => onVoid(line)} aria-label={t('venueSmartWebPos.bill.voidLine', { vars: { name: line.name } })}>
                  <BlockIcon fontSize="small" />
                </IconButton>
              ) : null}
              <Typography variant="body2" sx={{ minWidth: (theme) => theme.spacing(8), textAlign: 'right' }}>
                {showPaise(line.line_paise, symbol)}
              </Typography>
            </Stack>
          </ListItem>
        );
      })}
    </List>
  );
}
