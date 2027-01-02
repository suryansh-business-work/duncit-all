import { useMutation } from '@apollo/client/react';
import { Alert, Card, CardContent, Divider, FormControlLabel, Stack, Switch, Typography } from '@mui/material';
import { toVenueTableAutomationInput } from '@duncit/forms/schemas';
import { fireAndForget } from '@duncit/logs';
import { VENUE_TABLE_AUTOMATIONS, type VenueTableAutomationKey } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useSmartHost } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_SAVE_TABLE, type TableDetail } from './tables.documents';

interface Props {
  table: TableDetail;
  /** Reads the table again, so the switches show what was saved. */
  onSaved: () => Promise<unknown>;
}

/**
 * What the table does on its own: send a paid order to the kitchen, let guests
 * call staff from its QR, ask for cleaning. Each switch saves at once.
 */
export default function TableAutomations({ table, onSaved }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const { logger } = useSmartHost();
  const [send] = useMutation(WEB_SAVE_TABLE);
  const action = useSmartAction(t, 'venueSmartFloor.automations.failed', 'tableAutomations');
  const save = (key: VenueTableAutomationKey, on: boolean) =>
    action.run(async () => {
      await send({ variables: { input: toVenueTableAutomationInput(table, key, on) } });
      // It is saved by now: a failed read is logged, never shown as a failed save.
      await onSaved().catch((error: unknown) => logger.error('venue-smart', 'reloadTable', { error }));
    });
  return (
    <Card variant="outlined" data-testid="table-automations">
      <CardContent>
        <Stack spacing={1.5}>
          <Typography variant="h6" component="h2">
            {t('venueSmartFloor.automations.heading')}
          </Typography>
          <Stack divider={<Divider />} spacing={1.5}>
            {VENUE_TABLE_AUTOMATIONS.map(({ key, label, hint }) => (
              <FormControlLabel
                key={key}
                labelPlacement="start"
                sx={{ m: 0, gap: 1.5, justifyContent: 'space-between' }}
                control={
                  <Switch
                    checked={table.automations[key]}
                    disabled={action.busy}
                    onChange={(event) => fireAndForget(save(key, event.target.checked), logger, 'venue-smart', 'tableAutomations')}
                  />
                }
                label={
                  <Stack>
                    <Typography>{t(label)}</Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {t(hint)}
                    </Typography>
                  </Stack>
                }
                data-testid={`table-automation-${key}`}
              />
            ))}
          </Stack>
          {action.error ? (
            <Alert severity="error" role="alert" data-testid="table-automations-error">
              {action.error}
            </Alert>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
