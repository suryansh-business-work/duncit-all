import { Alert, Card, CardContent, Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { DuncitButton } from '@duncit/buttons';
import { useVenueSmartCopy } from '../pos/shared/copy';
import { minutesOf, NEXT_STATUS, type BoardCard } from './board.documents';

interface Props {
  card: BoardCard;
  busy: boolean;
  onMove: (card: BoardCard, next: NonNullable<(typeof NEXT_STATUS)[keyof typeof NEXT_STATUS]>) => void;
}

/** A wait past this many minutes is painted amber, past twice it red. */
const LATE_MINUTES = 10;

const waitColor = (minutes: number) => {
  if (minutes >= LATE_MINUTES * 2) return 'error';
  if (minutes >= LATE_MINUTES) return 'warning';
  return 'default';
};

/**
 * One ticket as the kitchen reads it: where it goes and how long it waited,
 * each dish with its quantity and notes, then the one next step. A guest's QR
 * order is shown here but moves on Food Orders.
 */
export default function TicketCard({ card, busy, onMove }: Readonly<Props>) {
  const { t } = useVenueSmartCopy();
  const minutes = minutesOf(card.age_seconds);
  const next = card.movable ? NEXT_STATUS[card.status] : null;
  const where = card.table_label ? t('venueSmartWebPos.kitchen.table', { vars: { label: card.table_label } }) : t('venueSmartWebPos.kitchen.takeAway');
  return (
    <Card variant="outlined" component="article" aria-label={t('venueSmartWebPos.kitchen.ticketLabel', { vars: { no: card.title } })} data-testid={`kitchen-card-${card.id}`}>
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6" component="h3">
              {card.title}
            </Typography>
            <Chip size="small" icon={<AccessTimeIcon />} color={waitColor(minutes)} label={t('venueSmartWebPos.kitchen.waited', { vars: { minutes } })} />
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {[where, t(card.source === 'QR' ? 'venueSmartWebPos.kitchen.qr' : 'venueSmartWebPos.kitchen.counter'), t(`venueSmartWebPos.kitchen.${card.status}`)].join(' · ')}
          </Typography>
          {card.note ? <Alert severity="info">{t('venueSmartOrders.card.note', { vars: { note: card.note } })}</Alert> : null}
          <List dense disablePadding>
            {card.lines.map((line, index) => (
              <ListItem key={`${card.id}-${index}`} disableGutters>
                <ListItemText
                  primary={`${line.qty} × ${line.name}`}
                  secondary={[line.size, ...line.modifiers, line.note].filter(Boolean).join(' · ') || null}
                  slotProps={{ primary: { sx: { fontWeight: 'fontWeightBold' } } }}
                />
              </ListItem>
            ))}
          </List>
          {next ? (
            <DuncitButton variant="contained" disabled={busy} onClick={() => onMove(card, next)} data-testid={`kitchen-move-${card.id}`}>
              {t('venueSmartWebPos.kitchen.moveTo', { vars: { status: t(`venueSmartWebPos.kitchen.${next}`) } })}
            </DuncitButton>
          ) : null}
          {card.source === 'QR' && card.status !== 'SERVED' ? (
            <Typography variant="caption" color="text.secondary">
              {t('venueSmartWebPos.kitchen.qrHint')}
            </Typography>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
