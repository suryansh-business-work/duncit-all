import { Alert, Box, Card, CardContent, Chip, List, ListItem, ListItemText, Stack, Typography } from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import QrCode2Icon from '@mui/icons-material/QrCode2';
import StickyNote2Icon from '@mui/icons-material/StickyNote2';
import { DuncitButton } from '@duncit/buttons';
import { onPhone, softGround, useIsPhone } from '../common/phone';
import { useVenueSmartCopy } from '../pos/shared/copy';
import { minutesOf, NEXT_STATUS, type BoardCard } from './board.documents';

interface Props {
  card: BoardCard;
  busy: boolean;
  onMove: (card: BoardCard, next: NonNullable<(typeof NEXT_STATUS)[keyof typeof NEXT_STATUS]>) => void;
}

/** The app's dot colour for each step. */
const STEP_TONE = { NEW: 'info.main', PREPARING: 'warning.main', READY: 'success.main', SERVED: 'text.secondary' } as const;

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
  // On a phone the step is a dot pill beside the title, as in the app, and the wait moves to the line below.
  const isPhone = useIsPhone();
  const step = t(`venueSmartWebPos.kitchen.${card.status}`);
  const meta = [where, t(card.source === 'QR' ? 'venueSmartWebPos.kitchen.qr' : 'venueSmartWebPos.kitchen.counter'), isPhone ? null : step].filter(Boolean).join(' · ');
  const waited = <Chip size="small" icon={<AccessTimeIcon />} color={waitColor(minutes)} label={t('venueSmartWebPos.kitchen.waited', { vars: { minutes } })} />;
  const pill = (
    <Chip
      size="small"
      label={step}
      data-testid={`kitchen-step-${card.id}`}
      sx={{ '&::before': { content: '""', width: 8, height: 8, ml: 1, borderRadius: '50%', bgcolor: STEP_TONE[card.status] } }}
    />
  );
  return (
    <Card variant="outlined" component="article" aria-label={t('venueSmartWebPos.kitchen.ticketLabel', { vars: { no: card.title } })} data-testid={`kitchen-card-${card.id}`}>
      <CardContent>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="h6" component="h3" sx={onPhone({ typography: 'h5', fontWeight: 700 })}>
              {card.title}
            </Typography>
            {isPhone ? pill : waited}
          </Stack>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography variant="body2" color="text.secondary">
              {meta}
            </Typography>
            {isPhone ? waited : null}
          </Stack>
          <List dense disablePadding>
            {card.lines.map((line, index) => (
              <ListItem key={`${card.id}-${index}`} disableGutters>
                <ListItemText
                  primary={
                    isPhone ? (
                      <>
                        <Box component="span" sx={{ display: 'inline-block', minWidth: 48, color: 'primary.main' }}>
                          {line.qty}×
                        </Box>
                        {line.name}
                      </>
                    ) : (
                      `${line.qty} × ${line.name}`
                    )
                  }
                  secondary={[line.size, ...line.modifiers, line.note].filter(Boolean).join(' · ') || null}
                  slotProps={{ primary: { sx: [{ fontWeight: 'fontWeightBold' }, onPhone({ fontSize: 18 })] }, secondary: { sx: onPhone({ pl: '48px' }) } }}
                />
              </ListItem>
            ))}
          </List>
          {card.note ? (
            <Alert severity="info" icon={<StickyNote2Icon fontSize="small" />} sx={onPhone({ border: 0, bgcolor: softGround })}>
              {t('venueSmartOrders.card.note', { vars: { note: card.note } })}
            </Alert>
          ) : null}
          {next ? (
            <DuncitButton variant="contained" disabled={busy} onClick={() => onMove(card, next)} sx={onPhone({ width: '100%', minHeight: 56 })} data-testid={`kitchen-move-${card.id}`}>
              {t('venueSmartWebPos.kitchen.moveTo', { vars: { status: t(`venueSmartWebPos.kitchen.${next}`) } })}
            </DuncitButton>
          ) : null}
          {card.source === 'QR' && card.status !== 'SERVED' ? (
            <Alert severity="info" icon={<QrCode2Icon fontSize="small" />} sx={onPhone({ border: 0, bgcolor: softGround })} data-testid={`kitchen-qr-note-${card.id}`}>
              {t('venueSmartWebPos.kitchen.qrHint')}
            </Alert>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
