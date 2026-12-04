import type { ComponentType } from 'react';
import { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useMe } from '@/hooks/useMe';
import type { RootStackParamList } from '@/navigation/types';
import { withStudioFlag } from '@/navigation/withStudioFlag';
import type { StudioOptionsRoute } from '@/utils/studio-mode';

/** What keeps one Studio option's screen: its app flag, its role and where it falls back to. */
export interface StudioOptionGate {
  /** The Admin app flag (`app_studio_*`) that shows the option in the app. */
  flag: string;
  /** The partner role the Partner app's SectionGate asks for. */
  role: 'HOST' | 'VENUE_OWNER' | 'ECOMM_MANAGER';
  /** The studio's Options screen — where the screen goes while its flag is off. */
  options: StudioOptionsRoute;
}

/**
 * Keeps a Studio option's screen behind its app flag (withStudioFlag) and its
 * studio's role — the RN twin of the Partner app's SectionGate plus the
 * catalogue's `appFlag`.
 *
 * No role: the pages answer any signed-in user (the server scopes data by
 * account, not by role), so somebody without the role goes Home, as the
 * Partner app sends them to `/`. Nothing is decided before the account lands.
 *
 * Applied at MODULE scope in the navigator (S6478), like withProductGate.
 */
export function withStudioOptionGate<P extends object>(
  Screen: ComponentType<P>,
  gate: StudioOptionGate,
): ComponentType<P> {
  function StudioRoleScreen(props: P) {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
    const roles = useMe().data?.me?.roles;
    const allowed = roles ? roles.includes(gate.role) : null;

    useEffect(() => {
      if (allowed === false) navigation.replace('Home', undefined);
    }, [allowed, navigation]);

    if (!allowed) return null;
    return <Screen {...props} />;
  }
  StudioRoleScreen.displayName = `withStudioOptionGate(${Screen.displayName ?? Screen.name})`;
  return withStudioFlag(StudioRoleScreen, gate.flag, gate.options);
}
