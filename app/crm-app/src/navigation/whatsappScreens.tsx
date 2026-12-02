import type { Translate } from '@/i18n/fallback';
import { BroadcastScreen } from '@/screens/user-leads/broadcasts/BroadcastScreen';
import { BulkSendScreen } from '@/screens/user-leads/send/BulkSendScreen';
import { UserLeadDetailScreen } from '@/screens/user-leads/UserLeadDetailScreen';
import { UserLeadEditorScreen } from '@/screens/user-leads/UserLeadEditorScreen';
import { UserLeadsScreen } from '@/screens/user-leads/UserLeadsScreen';
import { WaGroupCreateScreen } from '@/screens/wa-groups/WaGroupCreateScreen';
import { WaGroupScreen } from '@/screens/wa-groups/WaGroupScreen';
import { WaGroupsScreen } from '@/screens/wa-groups/WaGroupsScreen';
import { WaLogsScreen } from '@/screens/wa/logs/WaLogsScreen';
import { WaSafetyScreen } from '@/screens/wa/safety/WaSafetyScreen';
import { WaContactScreen } from '@/screens/whatsapp-generator/contact/WaContactScreen';
import { WhatsAppGeneratorScreen } from '@/screens/whatsapp-generator/WhatsAppGeneratorScreen';
import { Stack } from './stack';

/**
 * The WhatsApp screens of the stack: the Lead Generator, the leads with their
 * lists and bulk sends, the sending limits, the gateway log and running groups. Called inside
 * the navigator (a group, not a component), which gives each its error boundary.
 */
export const whatsappScreens = (t: Translate) => (
  <Stack.Group>
    <Stack.Screen
      name="WhatsAppGenerator"
      component={WhatsAppGeneratorScreen}
      options={{ title: t('shell.nav.whatsappLeadGenerator') }}
    />
    <Stack.Screen
      name="WaContact"
      component={WaContactScreen}
      getId={({ params }) => params.id}
      options={{ title: t('crmWaGen.person.facts') }}
    />
    <Stack.Screen
      name="WaSafety"
      component={WaSafetyScreen}
      options={{ title: t('crmWaGen.safety.title') }}
    />
    <Stack.Screen
      name="WaLogs"
      component={WaLogsScreen}
      options={{ title: t('crmWaGen.logs.title') }}
    />
    <Stack.Screen
      name="WaGroups"
      component={WaGroupsScreen}
      options={{ title: t('shell.nav.whatsappGroups') }}
    />
    <Stack.Screen
      name="WaGroup"
      component={WaGroupScreen}
      getId={({ params }) => `${params.accountKey}:${params.group.group_jid}`}
      options={{ title: t('marketing.waHub.groupsTitle') }}
    />
    <Stack.Screen
      name="WaGroupCreate"
      component={WaGroupCreateScreen}
      options={{ title: t('marketing.waHub.createGroup') }}
    />
    <Stack.Screen
      name="UserLeads"
      component={UserLeadsScreen}
      options={{ title: t('shell.nav.whatsappLeads') }}
    />
    <Stack.Screen
      name="UserLeadDetail"
      component={UserLeadDetailScreen}
      getId={({ params }) => params.id}
      options={{ title: '' }}
    />
    <Stack.Screen name="UserLeadEditor" component={UserLeadEditorScreen} options={{ title: '' }} />
    <Stack.Screen
      name="WaBulkSend"
      component={BulkSendScreen}
      options={{ title: t('crmWaLeads.bulk.send') }}
    />
    <Stack.Screen
      name="WaBroadcast"
      component={BroadcastScreen}
      getId={({ params }) => params.id}
      options={{ title: t('crmWaLeads.broadcast.title') }}
    />
  </Stack.Group>
);
