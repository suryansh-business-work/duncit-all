import { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { startOfDay } from 'date-fns';
import { Alert, Card, CardContent, Divider, Stack, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import EventBusyRoundedIcon from '@mui/icons-material/EventBusyRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import { formatDay } from '@duncit/app-settings';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { fireAndForget, logs } from '@duncit/logs';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { parseApiError, toggleDayKey } from '@duncit/utils';
import DateField from '../../components/DateField';
import { useTranslation } from '../../i18n/useTranslation';
import { UPDATE_VENUE_SETUP_SETTINGS } from '../venue-setup-shared/queries';

interface Props {
  venueId: string;
  /** The venue's saved leave dates ('yyyy-MM-dd'), from its settings. */
  holidays: readonly string[];
  /** Re-reads the venue once the dates are saved. */
  onSaved: () => Promise<unknown>;
}

/**
 * Leaves & Holidays — the dates the venue stays closed, added one at a time
 * (never a past date) and saved together through `updateVenueSettings
 * { holidays }`, so it works for an approved venue too. Nothing is sent until
 * Save, and Save waits for a change. The native app's VenueLeavesCard on mWeb.
 */
export default function VenueLeavesCard({ venueId, holidays, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const [dates, setDates] = useState<string[]>([...holidays]);
  const [picked, setPicked] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [update, { loading: saving }] = useMutation(UPDATE_VENUE_SETUP_SETTINGS);
  const savedKey = holidays.join();
  const dirty = dates.join() !== savedKey;

  // A re-read venue (after this save, or the calendar marking a holiday) is what the list shows.
  useEffect(() => setDates(savedKey ? savedKey.split(',') : []), [savedKey]);

  const add = () => {
    setDates((current) => (current.includes(picked) ? current : toggleDayKey(current, picked)));
    setPicked('');
  };

  const save = async () => {
    setFeedback(null);
    try {
      await update({ variables: { venue_doc_id: venueId, input: { holidays: dates } } });
      setFeedback({ ok: true, text: t('partners.venueSetup.leavesSaved') });
      await onSaved();
    } catch (e) {
      logs.mWeb.warn('venueLeaves', 'save', { error: e, venue_id: venueId });
      setFeedback({ ok: false, text: parseApiError(e, t('partners.venueSetup.saveFailed')) || t('partners.venueSetup.saveFailed') });
    }
  };

  return (
    <Card variant="outlined" data-testid="venue-leaves-card">
      <CardContent>
        <Stack spacing={2}>
          <Stack spacing={0.5}>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 800 }}>
              {t('partners.registerVenuePage.leavesAndHolidays')}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('partners.venueSetup.leavesIntro')}
            </Typography>
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'flex-start' } }}>
            <DateField
              label={t('partners.registerVenuePage.addALeaveDate')}
              helperText={t('partners.registerVenuePage.pickADateThenPressAdd')}
              value={picked}
              onChange={setPicked}
              minDate={startOfDay(new Date())}
              size="small"
            />
            <DuncitButton
              variant="outlined"
              size="small"
              startIcon={<AddRoundedIcon />}
              disabled={!picked}
              onClick={add}
              data-testid="venue-leaves-add"
              sx={{ flexShrink: 0, mt: { sm: 0.5 } }}
            >
              {t('partners.venueSetup.addLeave')}
            </DuncitButton>
          </Stack>
          {dates.length === 0 ? (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="venue-leaves-empty">
              {t('partners.registerVenuePage.noLeaveDatesYet')}
            </Typography>
          ) : (
            <Stack divider={<Divider flexItem />} data-testid="venue-leaves-list">
              {dates.map((date) => (
                <Stack key={date} direction="row" spacing={1.5} sx={{ alignItems: 'center' }} data-testid={`venue-leaves-date-${date}`}>
                  <EventBusyRoundedIcon color="primary" fontSize="small" />
                  <Typography variant="body2" sx={{ flex: 1, fontWeight: 600 }}>
                    {formatDay(date)}
                  </Typography>
                  <DuncitIconButton
                    color="error"
                    aria-label={t('partners.venueSetup.removeDate', { vars: { date: formatDay(date) } })}
                    onClick={() => setDates((current) => toggleDayKey(current, date))}
                    data-testid={`venue-leaves-remove-${date}`}
                  >
                    <CloseRoundedIcon fontSize="small" />
                  </DuncitIconButton>
                </Stack>
              ))}
            </Stack>
          )}
          <PinnedAction testId="venue-leaves-bar">
            {feedback && (
              <Alert severity={feedback.ok ? 'success' : 'error'} role={feedback.ok ? 'status' : 'alert'} data-testid="venue-leaves-feedback">
                {feedback.text}
              </Alert>
            )}
            <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
              <DuncitButton
                variant="contained"
                startIcon={<SaveRoundedIcon />}
                loading={saving}
                disabled={!dirty || saving}
                onClick={() => fireAndForget(save(), logs.mWeb, 'venueLeaves', 'save')}
                data-testid="venue-leaves-save"
              >
                {saving ? t('shell.common.saving') : t('partners.venueSetup.saveLeaves')}
              </DuncitButton>
            </Stack>
          </PinnedAction>
        </Stack>
      </CardContent>
    </Card>
  );
}
