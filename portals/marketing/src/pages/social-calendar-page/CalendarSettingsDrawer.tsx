import { useMutation } from '@apollo/client/react';
import { Alert, LinearProgress, Stack } from '@mui/material';
import { notify } from '@duncit/dialogs';
import { DetailsDrawer } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/app-settings';
import { useUserData } from '@duncit/user-context';
import { SAVE_SOCIAL_CALENDAR_SETTINGS, type CalendarSettingsInput } from '../social-accounts-page/planner/queries';
import { canPublish } from '../social-accounts-page/planner/roles';
import { useCalendarSettings } from '../social-accounts-page/planner/useCalendarSettings';
import { CalendarSettingsForm } from './calendar-settings-form';

/** What a save changes on the page: the settings themselves, and every mark and report judged by them. */
const REFRESH = ['SocialCalendarSettings', 'SocialCalendar', 'SocialScheduledPosts', 'SocialQualityReport', 'SocialWeeklyGoals'];

interface Props {
  open: boolean;
  onClose: () => void;
}

/** The calendar's settings beside the calendar. Everyone who works on it reads them; a manager saves them, and the drawer closes. */
export default function CalendarSettingsDrawer({ open, onClose }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const { settings, error } = useCalendarSettings();
  const [saveMut] = useMutation(SAVE_SOCIAL_CALENDAR_SETTINGS, { refetchQueries: REFRESH });

  const save = async (input: CalendarSettingsInput) => {
    try {
      await saveMut({ variables: { input } });
      notify(t('marketing.planner.settingsSaved'), 'success');
      onClose();
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  return (
    <DetailsDrawer open={open} title={t('marketing.planner.settingsTitle')} closeLabel={t('shell.common.close')} size="lg" onClose={onClose}>
      <Stack spacing={2} data-testid="calendar-settings-drawer">
        {!settings && !error && <LinearProgress />}
        {error && <Alert severity="error">{parseApiError(error)}</Alert>}
        {settings && <CalendarSettingsForm settings={settings} canEdit={canPublish(user?.roles)} onSubmit={save} />}
      </Stack>
    </DetailsDrawer>
  );
}
