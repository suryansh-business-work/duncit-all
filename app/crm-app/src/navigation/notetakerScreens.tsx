import type { Translate } from '@/i18n/fallback';
import { NotetakerMeetingScreen } from '@/screens/notetaker/NotetakerMeetingScreen';
import { NotetakerScheduleScreen } from '@/screens/notetaker/NotetakerScheduleScreen';
import { NotetakerScreen } from '@/screens/notetaker/NotetakerScreen';
import { Stack } from './stack';

/**
 * CRM › Note Taker: the meetings, sending the bot, and one meeting. Called
 * inside the navigator (a group, not a component), which gives each its error boundary.
 */
export const notetakerScreens = (t: Translate) => (
  <Stack.Group>
    <Stack.Screen
      name="Notetaker"
      component={NotetakerScreen}
      options={{ title: t('shell.nav.crmNoteTaker') }}
    />
    <Stack.Screen
      name="NotetakerSchedule"
      component={NotetakerScheduleScreen}
      options={{ title: t('notetaker.schedule.title') }}
    />
    <Stack.Screen
      name="NotetakerMeeting"
      component={NotetakerMeetingScreen}
      getId={({ params }) => params.id}
      options={{ title: '' }}
    />
  </Stack.Group>
);
