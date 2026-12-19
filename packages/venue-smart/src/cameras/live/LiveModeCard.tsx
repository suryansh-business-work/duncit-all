import { useId, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client/react';
import { Alert, Card, CardContent, Collapse, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { VENUE_LIVE_MODE_COPY, type VenueLiveMode } from '@duncit/utils';
import { useFloorCopy } from '../../common/copy';
import { useSmartAction } from '../../common/useSmartAction';
import ChoiceList from '../ChoiceList';
import { WEB_LIVE_SETTINGS, WEB_SET_LIVE_MODE } from './live.documents';

const MODES: readonly VenueLiveMode[] = ['AUTO', 'LOCAL_ONLY', 'OFF'];

interface Props {
  venueId: string;
  /** The way changed: whoever shows the live view starts it again. */
  onChanged?: () => void;
}

/** Who carries the live picture, closed to one line until it is opened. The owner's Cameras page and the Venues portal show the same switch. */
export default function LiveModeCard({ venueId, onChanged }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const { data } = useQuery(WEB_LIVE_SETTINGS, { variables: { venue_id: venueId }, fetchPolicy: 'cache-and-network' });
  const [send] = useMutation(WEB_SET_LIVE_MODE, { refetchQueries: [WEB_LIVE_SETTINGS] });
  const action = useSmartAction(t, 'venueSmartCameras.common.saveFailed', 'setLiveMode');
  const mode = data?.venueLiveSettings.mode;
  // Off with the plan or the flag, or not loaded: the live view itself says what is wrong.
  if (!mode) return null;

  const choose = async (next: VenueLiveMode) => {
    if (!(await action.run(() => send({ variables: { venue_id: venueId, mode: next } })))) return;
    setOpen(false);
    onChanged?.();
  };

  return (
    <Card variant="outlined" data-testid="live-mode">
      <CardContent>
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Stack>
            <Typography variant="subtitle1" component="h2">
              {t('venueSmartCameras.live.mode.title')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="live-mode-now">
              {t(VENUE_LIVE_MODE_COPY[mode].labelKey)}
            </Typography>
          </Stack>
          <DuncitButton onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={panelId} data-testid="live-mode-toggle">
            {t(open ? 'venueSmartCameras.common.close' : 'venueSmartCameras.common.change')}
          </DuncitButton>
        </Stack>
        <Collapse in={open} id={panelId} unmountOnExit>
          <ChoiceList
            label={t('venueSmartCameras.live.mode.question')}
            options={MODES.map((value) => ({ value, label: t(VENUE_LIVE_MODE_COPY[value].labelKey), hint: t(VENUE_LIVE_MODE_COPY[value].hintKey) }))}
            value={mode}
            onChange={choose}
            testId="live-mode-choices"
          />
        </Collapse>
        {action.error ? (
          <Alert severity="error" role="alert" sx={{ mt: 1.5 }} data-testid="live-mode-error">
            {action.error}
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}
