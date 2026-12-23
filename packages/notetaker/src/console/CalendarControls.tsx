import { useMutation } from '@apollo/client/react';
import { FormControlLabel, FormHelperText, Stack, Switch, Typography } from '@mui/material';
import EventIcon from '@mui/icons-material/Event';
import SyncIcon from '@mui/icons-material/Sync';
import type { NotetakerSource } from '@duncit/gql-types';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '../i18n';
import {
  CONNECT_NOTETAKER_CALENDAR,
  DISCONNECT_NOTETAKER_CALENDAR,
  SET_NOTETAKER_CALENDAR_AUTO_JOIN,
  SYNC_NOTETAKER_CALENDAR,
  type NotetakerAvailability,
} from '../operations';
import { useRun } from '../run';

export interface CalendarControlsProps {
  source: NotetakerSource;
  availability: NotetakerAvailability;
  /** After a change: re-read the availability (and the lists a sync may have added to). */
  onChanged: () => void;
}

const HINT_ID = 'notetaker-auto-join-hint';

/** The Note Taker switch (auto-join my calendar meetings), the Google Calendar connection and Sync now. */
export default function CalendarControls({ source, availability, onChanged }: Readonly<CalendarControlsProps>) {
  const { t } = useTranslation();
  const run = useRun();
  const [setAutoJoin, autoJoin] = useMutation(SET_NOTETAKER_CALENDAR_AUTO_JOIN);
  const [connect, connecting] = useMutation<{ connectNotetakerCalendar: string }>(CONNECT_NOTETAKER_CALENDAR);
  const [disconnect, disconnecting] = useMutation(DISCONNECT_NOTETAKER_CALENDAR);
  const [sync, syncing] = useMutation<{ syncNotetakerCalendar: number }>(SYNC_NOTETAKER_CALENDAR);
  const connected = availability.calendar_connected;
  const off = !availability.enabled;

  const toggle = async (enabled: boolean) => {
    const done = await run(() => setAutoJoin({ variables: { source, enabled } }), t(enabled ? 'notetaker.calendar.autoJoinOn' : 'notetaker.calendar.autoJoinOff'));
    if (done) onChanged();
  };

  // Google's consent page opens in a new tab; the server finishes the link and the page re-reads it on return.
  const openConsent = async () => {
    const result = await run(() => connect({ variables: { source } }));
    const url = result?.data?.connectNotetakerCalendar;
    if (!url) return;
    const tab = window.open(url, '_blank');
    if (tab) tab.opener = null;
    else notifyError(t('notetaker.calendar.popupBlocked'));
  };

  const unlink = async () => {
    const done = await run(() => disconnect(), t('notetaker.calendar.disconnected'));
    if (done) onChanged();
  };

  const syncNow = async () => {
    const result = await run(() => sync({ variables: { source } }));
    if (!result) return;
    notifySuccess(t('notetaker.calendar.synced', { vars: { count: result.data?.syncNotetakerCalendar ?? 0 } }));
    onChanged();
  };

  return (
    <SectionCard title={t('notetaker.calendar.title')}>
      <Stack spacing={1.5} data-testid="notetaker-calendar">
        <Stack>
          <FormControlLabel
            control={
              <Switch
                checked={availability.calendar_auto_join}
                disabled={off || !connected || autoJoin.loading}
                onChange={(event) => toggle(event.target.checked)}
                slotProps={{ input: { 'aria-describedby': HINT_ID } }}
              />
            }
            label={t('notetaker.calendar.autoJoin')}
          />
          <FormHelperText id={HINT_ID} sx={{ mt: -0.5, ml: 0 }}>
            {t('notetaker.calendar.autoJoinHint')}
          </FormHelperText>
        </Stack>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {connected ? t('notetaker.calendar.connectedAs', { vars: { email: availability.calendar_email } }) : t('notetaker.calendar.notConnected')}
        </Typography>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
          {connected ? (
            <>
              <DuncitButton variant="outlined" startIcon={<SyncIcon />} onClick={syncNow} loading={syncing.loading} disabled={off || syncing.loading} data-testid="notetaker-sync">
                {t('notetaker.calendar.sync')}
              </DuncitButton>
              <DuncitButton color="error" onClick={unlink} disabled={disconnecting.loading} data-testid="notetaker-disconnect">
                {t('notetaker.calendar.disconnect')}
              </DuncitButton>
            </>
          ) : (
            <DuncitButton variant="outlined" startIcon={<EventIcon />} onClick={openConsent} disabled={off || connecting.loading} data-testid="notetaker-connect">
              {t('notetaker.calendar.connect')}
            </DuncitButton>
          )}
        </Stack>
      </Stack>
    </SectionCard>
  );
}
