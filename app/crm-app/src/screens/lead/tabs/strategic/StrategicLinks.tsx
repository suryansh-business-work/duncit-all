import { Linking } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { fireAndForget, logs } from '@duncit/logs';
import { NEARBY_LEAD_KIND, strategicWebUrl, type NearbyAnchorType } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import type { AppStackParamList } from '@/navigation/types';

/** Open an address outside the app; only one `strategicWebUrl` has passed, never a raw one. */
export const openWeb = (address: string): void =>
  fireAndForget(Linking.openURL(address), logs.crmApp, 'crm-app/StrategicLinks', 'openURL');

interface Props {
  href: string | null | undefined;
  label: string;
  testID: string;
}

/** A button that opens a web address; nothing when there is none. */
export function WebButton({ href, label, testID }: Readonly<Props>) {
  const address = strategicWebUrl(href);
  if (!address) return null;
  return (
    <DuncitButton
      label={label}
      size="sm"
      variant="outline"
      onPress={() => openWeb(address)}
      testID={testID}
    />
  );
}

/** Opens a partner's own lead inside the app, where the portal opens its page in a new tab. */
export function useOpenLead() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  return (leadId: string, type: NearbyAnchorType) =>
    navigation.push('LeadDetail', { kind: NEARBY_LEAD_KIND[type], id: leadId });
}
