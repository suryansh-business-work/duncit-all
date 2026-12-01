import type { Translate } from '@/i18n/fallback';
import { AgentScreen } from '@/screens/agent/AgentScreen';
import { AskBotScreen } from '@/screens/agent/AskBotScreen';
import { AskBotsScreen } from '@/screens/agent/AskBotsScreen';
import { ProfileScreen } from '@/screens/profile/ProfileScreen';
import { Stack } from './stack';

/**
 * What the portal keeps in its header: the person's profile, the Agent and Ask
 * Bot. Called inside the navigator (a group, not a component), which gives each
 * its error boundary.
 */
export const accountScreens = (t: Translate) => (
  <Stack.Group>
    <Stack.Screen
      name="Profile"
      component={ProfileScreen}
      options={{ title: t('shell.profile.title') }}
    />
    <Stack.Screen
      name="Agent"
      component={AgentScreen}
      options={{ title: t('shell.agent.title') }}
    />
    <Stack.Screen
      name="AskBots"
      component={AskBotsScreen}
      options={{ title: t('shell.askBot.title') }}
    />
    <Stack.Screen
      name="AskBot"
      component={AskBotScreen}
      getId={({ params }) => params.bot}
      options={{ title: t('shell.askBot.title') }}
    />
  </Stack.Group>
);
